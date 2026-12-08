defmodule Grange.Casino.PokerState do
  @moduledoc """
  Stateless helpers for `Grange.Casino.Poker`.

  Everything here takes a poker state and returns a value (or a new state), so
  the main module can stay focused on the betting flow. Kept separate to satisfy
  the file-size cap and to make the pure state math easy to test in isolation.
  """

  alias Grange.Casino.{Cards, PokerHand}

  @doc "A fresh, seated-out seat."
  def empty_seat do
    %{hole: [], committed: 0, total: 0, stack: 0, folded: false, all_in: false, acted: false}
  end

  @doc "Applies `fun` to one seat."
  def update_seat(state, user, fun), do: %{state | seats: Map.update!(state.seats, user, fun)}

  # --- betting helpers -----------------------------------------------

  @doc "Whether `user` can still act (not folded, has chips)."
  def act?(state, user) do
    seat = state.seats[user]
    not seat.folded and seat.stack > 0
  end

  @doc "Counts seats that can still act."
  def count_actionable(state), do: Enum.count(state.order, &act?(state, &1))

  @doc "The seats still in the hand."
  def non_folded(%{order: order, seats: seats}) do
    Enum.filter(order, fn user -> not seats[user].folded end)
  end

  @doc "Chips in the middle."
  def pot(%{order: order, seats: seats}) do
    Enum.reduce(order, 0, fn user, acc -> acc + seats[user].total end)
  end

  @doc "True when every seat that can act has acted and matched the bet."
  def round_complete?(state) do
    actionable = Enum.filter(state.order, &act?(state, &1))

    actionable == [] or
      Enum.all?(actionable, fn user ->
        seat = state.seats[user]
        seat.acted and seat.committed == state.current_bet
      end)
  end

  @doc "Moves chips from a seat into the pot."
  def commit(state, user, amount) do
    update_seat(state, user, fn seat ->
      stack = seat.stack - amount

      %{
        seat
        | stack: stack,
          committed: seat.committed + amount,
          total: seat.total + amount,
          all_in: stack == 0
      }
    end)
  end

  @doc "Flags a seat as having acted this street."
  def mark_acted(state, user), do: update_seat(state, user, &%{&1 | acted: true})

  @doc "Clears the acted flag for every live opponent."
  def reset_opponents_acted(state, user) do
    seats =
      Map.new(state.seats, fn {name, seat} ->
        {name, if(name == user or seat.folded, do: seat, else: %{seat | acted: false})}
      end)

    %{state | seats: seats}
  end

  @doc "The most a live opponent can still put in."
  def min_opponent_capacity(state, user) do
    capacities =
      for name <- state.order, name != user, not state.seats[name].folded do
        state.seats[name].stack + state.seats[name].committed
      end

    if capacities == [],
      do: state.seats[user].stack + state.seats[user].committed,
      else: Enum.min(capacities)
  end

  @doc "The next seat after `username` that can act."
  def next_actor_after(state, username) do
    start =
      case Enum.find_index(state.order, &(&1 == username)) do
        nil -> 0
        index -> index + 1
      end

    scan_actor(state, start)
  end

  @doc "The first seat after the button that can act."
  def next_actor_from_button(state), do: scan_actor(state, state.button + 1)

  @doc "Scans forward from `start` for the first seat that can act."
  def scan_actor(%{order: order} = state, start) do
    n = length(order)

    Enum.find_value(0..(n - 1), fn offset ->
      user = Enum.at(order, rem(start + offset, n))
      if act?(state, user), do: user
    end)
  end

  # --- results -------------------------------------------------------

  @doc "Best hand per contender."
  def hand_scores(state, contenders) do
    Map.new(contenders, fn user ->
      {user, PokerHand.best(state.seats[user].hole ++ state.community)}
    end)
  end

  @doc "Splits `amount` across `winners`, giving the remainder to the first."
  def split_pot(effects, winners, amount) do
    share = div(amount, length(winners))
    remainder = rem(amount, length(winners))

    winners
    |> Enum.with_index()
    |> Enum.reduce(effects, fn {user, index}, eff ->
      credit(eff, user, share + if(index == 0, do: remainder, else: 0))
    end)
  end

  @doc "Maps a hand category atom to its strength rank."
  def category_rank(category) do
    Enum.find_index(
      ~w(highCard pair twoPair trips straight flush fullHouse quads straightFlush)a,
      &(&1 == category)
    )
  end

  # --- messages ------------------------------------------------------

  @doc "Rebuilds the state's status message."
  def with_message(state), do: %{state | message: turn_message(state)}

  @doc false
  def turn_message(%{phase: :showdown, winners: [winner]}), do: "#{winner} wins the pot."

  def turn_message(%{phase: :showdown, winners: winners}),
    do: "Split pot: #{Enum.join(winners, ", ")}."

  def turn_message(%{seats: seats, actor: actor, current_bet: bet}) do
    need = bet - seats[actor].committed
    if need > 0, do: "#{actor}'s turn to call #{need}.", else: "#{actor}'s turn to check or bet."
  end

  # --- hand setup ----------------------------------------------------

  @doc "Clears each seat for a new hand (stacks are set by `hydrate_stacks/2`)."
  def reset_hand(state) do
    seats =
      Map.new(state.seats, fn {user, seat} ->
        {user,
         %{seat | hole: [], committed: 0, total: 0, folded: false, all_in: false, acted: false}}
      end)

    %{
      state
      | seats: seats,
        community: [],
        winners: [],
        current_bet: 0,
        min_raise: state.big_blind,
        actor: nil
    }
  end

  @doc "Advances the dealer button."
  def rotate_button(%{order: order, button: button} = state) when order != [] do
    %{state | button: rem(button + 1, length(order))}
  end

  @doc "Sets every seat's stack from the wallet balances."
  def hydrate_stacks(state, balances) do
    seats =
      Map.new(state.seats, fn {user, seat} ->
        {user, %{seat | stack: Map.get(balances, user, 0)}}
      end)

    %{state | seats: seats}
  end

  @doc "Deals two hole cards to every seat."
  def deal_holes(state) do
    Enum.reduce(state.order, state, fn user, acc ->
      {hole, deck} = draw_many(acc.deck, 2)
      %{acc | deck: deck, seats: Map.put(acc.seats, user, %{acc.seats[user] | hole: hole})}
    end)
  end

  @doc "Posts the small and big blinds."
  def post_blinds(state) do
    {sb, bb} = blind_users(state)
    sb_amount = min(state.small_blind, state.seats[sb].stack)
    bb_amount = min(state.big_blind, state.seats[bb].stack)
    state = state |> commit(sb, sb_amount) |> commit(bb, bb_amount)
    effects = effects() |> debit(sb, sb_amount) |> debit(bb, bb_amount)
    {%{state | current_bet: max(sb_amount, bb_amount)}, effects}
  end

  @doc "Deals the next street and resets the per-street betting."
  def deal_street(state) do
    {cards, deck} = draw_many(state.deck, community_count(state.street))

    seats =
      Map.new(state.seats, fn {user, seat} -> {user, %{seat | committed: 0, acted: false}} end)

    %{
      state
      | community: state.community ++ cards,
        deck: deck,
        street: next_street(state.street),
        current_bet: 0,
        min_raise: state.big_blind,
        seats: seats
    }
  end

  @doc "Deals any missing community cards (for an all-in run-out)."
  def refill_community(%{community: community} = state) when length(community) >= 5, do: state

  def refill_community(state) do
    {cards, deck} = draw_many(state.deck, 5 - length(state.community))
    %{state | community: state.community ++ cards, deck: deck}
  end

  defp blind_users(%{order: order, button: button}) do
    n = length(order)

    if n == 2 do
      {Enum.at(order, button), Enum.at(order, rem(button + 1, n))}
    else
      {Enum.at(order, rem(button + 1, n)), Enum.at(order, rem(button + 2, n))}
    end
  end

  defp community_count(:preflop), do: 3
  defp community_count(_street), do: 1

  defp next_street(:preflop), do: :flop
  defp next_street(:flop), do: :turn
  defp next_street(:turn), do: :river

  # --- deck ----------------------------------------------------------

  defp draw_many(deck, count) when count <= 0, do: {[], deck}

  defp draw_many(deck, count) do
    {card, deck} = draw(deck)
    {cards, deck} = draw_many(deck, count - 1)
    {[card | cards], deck}
  end

  defp draw([]), do: draw(Cards.shuffle(Cards.deck()))
  defp draw([card | rest]), do: {card, rest}

  # --- effects -------------------------------------------------------

  @doc "An empty effect map."
  def effects, do: %{debits: %{}, credits: %{}}

  @doc "Adds a debit to the effect map."
  def debit(effects, _user, amount) when amount <= 0, do: effects
  def debit(effects, user, amount), do: %{effects | debits: bump(effects.debits, user, amount)}

  @doc "Adds a credit to the effect map."
  def credit(effects, _user, amount) when amount <= 0, do: effects
  def credit(effects, user, amount), do: %{effects | credits: bump(effects.credits, user, amount)}

  defp bump(map, key, amount), do: Map.update(map, key, amount, &(&1 + amount))
end
