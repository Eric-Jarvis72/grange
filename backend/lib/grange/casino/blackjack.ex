defmodule Grange.Casino.Blackjack do
  @moduledoc """
  Server-authoritative multi-seat blackjack.

  Any number of seated players bet against one shared dealer. A round starts
  once every seated player has placed a bet; hands resolve in seat order, then
  the dealer draws once and every hand settles. The engine is pure: it never
  touches the database or the network. Money movements are returned as effects
  (`%{debits: %{user => amt}, credits: %{user => amt}}`) for the caller to
  apply, so a rejected action can never move chips.

  Mirrors `src/world/blackjack.ts` and `blackjackGame.ts`; the client only
  renders snapshots. Deck handling lives in `Grange.Casino.BlackjackDeal`.
  """

  alias Grange.Casino.BlackjackDeal, as: D
  alias Grange.Casino.{BlackjackView, Cards}

  @min_bet 5
  @max_hands 4
  @natural_multiplier 2.5
  @win_multiplier 2
  @push_multiplier 1
  @surrender_multiplier 0.5

  defstruct phase: :betting,
            deck: [],
            dealer: [],
            seats: %{},
            order: [],
            active: nil,
            message: "Place your bets.",
            min_bet: @min_bet

  @type effect :: %{
          debits: %{String.t() => non_neg_integer()},
          credits: %{String.t() => non_neg_integer()}
        }
  @type t :: %__MODULE__{}

  @doc "Minimum wager, mirrored on the client."
  def min_bet, do: @min_bet

  @doc "Builds a fresh table. `:deck` scripts the draw order for tests."
  def new(opts \\ []) do
    %__MODULE__{
      min_bet: Keyword.get(opts, :min_bet, @min_bet),
      deck: Keyword.get(opts, :deck, [])
    }
  end

  @doc "Adds a seat. A player who joins mid-round sits the current hand out."
  def sit(%{seats: seats, order: order} = state, username) do
    if Map.has_key?(seats, username) do
      state
    else
      seat = %{bet: 0, waiting: state.phase != :betting, hands: []}
      %{state | seats: Map.put(seats, username, seat), order: order ++ [username]}
    end
  end

  @doc "Removes a seat, forfeiting chips already committed to the pot."
  def leave(state, username) do
    state = %{
      state
      | seats: Map.delete(state.seats, username),
        order: List.delete(state.order, username)
    }

    if state.phase == :play and match?({^username, _}, state.active) do
      advance(state, effects())
    else
      {state, effects()}
    end
  end

  @doc "Sets this seat's wager for the coming round."
  def set_bet(%{phase: :betting, seats: seats} = state, username, amount)
      when is_integer(amount) and amount >= @min_bet do
    case seats[username] do
      nil -> {:error, "not seated"}
      seat -> {:ok, %{state | seats: Map.put(seats, username, %{seat | bet: amount})}}
    end
  end

  def set_bet(%{phase: :betting}, _username, amount) when not is_integer(amount),
    do: {:error, "invalid bet"}

  def set_bet(%{phase: :betting}, _username, _amount), do: {:error, "minimum bet is #{@min_bet}"}
  def set_bet(_state, _username, _amount), do: {:error, "betting is closed"}

  @doc "Deals a round once every seat has bet. Returns the chips it debited."
  def deal(%{phase: :betting} = state, balances) do
    case deal_error(state, balances) do
      nil -> do_deal(state)
      reason -> {:error, reason}
    end
  end

  def deal(_state, _balances), do: {:error, "a round is already in progress"}

  @doc "Applies a player action to their active hand."
  def action(state, username, kind) do
    case check_turn(state, username) do
      :ok -> do_action(state, username, kind)
      error -> error
    end
  end

  @doc "Clears the table back to betting after a settled round."
  def next_hand(%{phase: :settled} = state) do
    seats =
      Map.new(state.seats, fn {user, seat} ->
        {user, %{seat | bet: 0, waiting: false, hands: []}}
      end)

    %{state | phase: :betting, dealer: [], active: nil, seats: seats, message: "Place your bets."}
  end

  def next_hand(state), do: state

  @doc "A viewer-specific snapshot for the wire."
  def snapshot(state, viewer, balance),
    do: BlackjackView.snapshot(state, viewer, balance)

  # --- actions -------------------------------------------------------

  defp do_action(state, username, :surrender) do
    [hand] = state.seats[username].hands

    if length(hand.cards) == 2 and not hand.doubled do
      state = update_hand(state, username, 0, &%{&1 | surrendered: true, done: true})
      {state, effects} = advance(state, effects())
      {:ok, state, effects}
    else
      {:error, "cannot surrender"}
    end
  end

  defp do_action(state, username, :stand) do
    index = elem(state.active, 1)
    state = update_hand(state, username, index, &%{&1 | done: true})
    {state, effects} = advance(state, effects())
    {:ok, state, effects}
  end

  defp do_action(state, username, :hit) do
    index = elem(state.active, 1)
    {card, state} = D.draw(state)
    hand = Enum.at(state.seats[username].hands, index)
    hand = %{hand | cards: hand.cards ++ [card]}
    done = Cards.hand_value(hand.cards) |> elem(0) >= 21
    state = update_hand(state, username, index, fn _ -> %{hand | done: done} end)

    if done do
      {state, effects} = advance(state, effects())
      {:ok, state, effects}
    else
      {:ok, %{state | active: {username, index}}, effects()}
    end
  end

  defp do_action(state, username, :double) do
    index = elem(state.active, 1)
    hand = Enum.at(state.seats[username].hands, index)

    if length(hand.cards) == 2 do
      {card, state} = D.draw(state)

      hand = %{
        hand
        | cards: hand.cards ++ [card],
          wager: hand.wager * 2,
          doubled: true,
          done: true
      }

      state = update_hand(state, username, index, fn _ -> hand end)
      {state, effects} = advance(state, effects())
      {:ok, state, debit(effects, username, div(hand.wager, 2))}
    else
      {:error, "cannot double"}
    end
  end

  defp do_action(state, username, :split) do
    index = elem(state.active, 1)
    seat = state.seats[username]
    hand = Enum.at(seat.hands, index)

    cond do
      length(hand.cards) != 2 -> {:error, "cannot split"}
      not Cards.splittable?(hand.cards) -> {:error, "cannot split"}
      length(seat.hands) >= @max_hands -> {:error, "no more splits"}
      true -> split_hand(state, username, index, hand)
    end
  end

  defp split_hand(state, username, index, hand) do
    [first, second] = hand.cards
    {c_left, state} = D.draw(state)
    {c_right, state} = D.draw(state)
    aces = first.rank == "A" and second.rank == "A"
    left = %{hand | cards: [first, c_left], from_split: true, done: aces}
    right = %{D.make_hand(hand.wager, true) | cards: [second, c_right], done: aces}

    hands =
      List.replace_at(state.seats[username].hands, index, left)
      |> List.insert_at(index + 1, right)

    state = put_in(state.seats[username].hands, hands)
    effects = debit(effects(), username, hand.wager)

    if aces do
      {state, effects} = advance(state, effects)
      {:ok, state, effects}
    else
      {:ok, %{state | active: {username, index}}, effects}
    end
  end

  # --- turn flow -----------------------------------------------------

  defp advance(state, effects) do
    case next_unfinished(state) do
      nil -> run_dealer(state, effects)
      spot -> {%{state | active: spot, message: "Hit or stand?"}, effects}
    end
  end

  defp next_unfinished(state) do
    spots = hand_spots(state)

    start =
      case Enum.find_index(spots, fn {user, index} -> state.active == {user, index} end) do
        nil -> 0
        n -> n + 1
      end

    Enum.find(Enum.drop(spots, start), fn {user, index} ->
      not Enum.at(state.seats[user].hands, index).done
    end)
  end

  defp hand_spots(%{order: order, seats: seats}) do
    for user <- order, {_hand, index} <- Enum.with_index(seats[user].hands), do: {user, index}
  end

  defp run_dealer(state, effects) do
    settle(D.draw_until_stand(state), effects)
  end

  defp settle(state, effects) do
    dealer_total = Cards.hand_value(state.dealer) |> elem(0)

    {seats, effects} =
      Enum.reduce(state.order, {state.seats, effects}, fn user, {seats, eff} ->
        {hands, eff} =
          Enum.map_reduce(seats[user].hands, eff, fn hand, eff ->
            result = result_for(hand, state.dealer, dealer_total)
            {%{hand | result: result}, credit(eff, user, payout(hand.wager, result))}
          end)

        {Map.put(seats, user, %{seats[user] | hands: hands}), eff}
      end)

    {%{state | seats: seats, phase: :settled, active: nil, message: "Round over."}, effects}
  end

  defp result_for(%{surrendered: true}, _dealer, _dealer_total), do: :surrender

  defp result_for(hand, dealer, dealer_total) do
    total = Cards.hand_value(hand.cards) |> elem(0)

    cond do
      total > 21 ->
        :bust

      Cards.blackjack?(hand.cards) and not hand.from_split ->
        if Cards.blackjack?(dealer), do: :push, else: :blackjack

      dealer_total > 21 or total > dealer_total ->
        :win

      total == dealer_total ->
        :push

      true ->
        :lose
    end
  end

  defp payout(wager, result) do
    case result do
      :blackjack -> trunc(wager * @natural_multiplier)
      :win -> trunc(wager * @win_multiplier)
      :push -> trunc(wager * @push_multiplier)
      :surrender -> trunc(wager * @surrender_multiplier)
      _ -> 0
    end
  end

  # Naturals resolve before anyone acts: a dealer natural ends the round, and a
  # player natural is a done hand that skips straight to the showdown.
  defp resolve_naturals(state, effects) do
    state = mark_natural_blackjacks(state)

    all_done =
      Enum.all?(state.order, fn user -> Enum.all?(state.seats[user].hands, & &1.done) end)

    if Cards.blackjack?(state.dealer) or all_done do
      settle(state, effects)
    else
      advance(state, effects)
    end
  end

  defp mark_natural_blackjacks(state) do
    Enum.reduce(state.order, state, fn user, acc ->
      if Cards.blackjack?(Enum.at(acc.seats[user].hands, 0).cards) do
        update_hand(acc, user, 0, &%{&1 | done: true})
      else
        acc
      end
    end)
  end

  # --- dealing -------------------------------------------------------

  defp do_deal(state) do
    {state, effects} = deal_cards(state)
    {state, effects} = resolve_naturals(%{state | phase: :play}, effects)
    {:ok, state, effects}
  end

  defp deal_cards(state) do
    {state, effects} =
      Enum.reduce(state.order, {state, effects()}, fn user, {acc, eff} ->
        {c1, acc} = D.draw(acc)
        {c2, acc} = D.draw(acc)
        wager = acc.seats[user].bet
        hand = %{D.make_hand(wager) | cards: [c1, c2]}
        acc = put_in(acc.seats[user], %{acc.seats[user] | waiting: false, hands: [hand]})
        {acc, debit(eff, user, wager)}
      end)

    {d1, state} = D.draw(state)
    {d2, state} = D.draw(state)
    {%{state | dealer: [d1, d2]}, effects}
  end

  defp deal_error(state, balances) do
    order = state.order

    cond do
      order == [] ->
        "no players seated"

      Enum.any?(order, &(state.seats[&1].bet < state.min_bet)) ->
        "every player must place a bet"

      Enum.any?(order, &(Map.get(balances, &1, 0) < state.seats[&1].bet)) ->
        "not enough Grangecoin"

      true ->
        nil
    end
  end

  # --- helpers -------------------------------------------------------

  defp check_turn(%{phase: :play, active: {user, _}}, username) when user == username, do: :ok
  defp check_turn(_state, _username), do: {:error, "not your turn"}

  defp update_hand(state, username, index, fun) do
    hands = List.update_at(state.seats[username].hands, index, fun)
    put_in(state.seats, Map.put(state.seats, username, %{state.seats[username] | hands: hands}))
  end

  defp effects, do: %{debits: %{}, credits: %{}}
  defp debit(effects, _user, amount) when amount <= 0, do: effects
  defp debit(effects, user, amount), do: %{effects | debits: bump(effects.debits, user, amount)}
  defp credit(effects, _user, amount) when amount <= 0, do: effects

  defp credit(effects, user, amount),
    do: %{effects | credits: bump(effects.credits, user, amount)}

  defp bump(map, key, amount), do: Map.update(map, key, amount, &(&1 + amount))
end
