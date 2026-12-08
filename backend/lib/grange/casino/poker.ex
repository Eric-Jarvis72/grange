defmodule Grange.Casino.Poker do
  @moduledoc """
  Server-authoritative multi-seat no-limit Texas Hold'em.

  Two to six seated players share a table and bet against each other with
  shared community cards and a single pot. Bets are capped to the smallest
  remaining stack among live opponents, so every caller can always match and
  the pot never needs side pots; a big stack cannot force a short stack all-in
  for more than it has.

  The engine is pure: it tracks each seat's chips behind (`stack`) and returns
  the wallet movements it caused as effects. The GenServer wrapper applies them,
  so a rejected action moves nothing. Mirrors `src/world/pokerHand.ts` for
  showdowns; `Grange.Casino.PokerState` holds the stateless state math.
  """

  alias Grange.Casino.PokerHand
  alias Grange.Casino.PokerState, as: S
  alias Grange.Casino.PokerView

  @small_blind 5
  @big_blind 10
  @max_seats 6

  defstruct phase: :waiting,
            street: :preflop,
            deck: [],
            community: [],
            seats: %{},
            order: [],
            button: 0,
            current_bet: 0,
            min_raise: @big_blind,
            actor: nil,
            message: "Waiting for players.",
            winners: [],
            small_blind: @small_blind,
            big_blind: @big_blind,
            max_seats: @max_seats

  @type effect :: %{
          debits: %{String.t() => non_neg_integer()},
          credits: %{String.t() => non_neg_integer()}
        }
  @type t :: %__MODULE__{}

  def min_players, do: 2
  def max_seats, do: @max_seats
  def big_blind, do: @big_blind

  @doc "Builds a fresh table. `:deck` scripts the draw order for tests."
  def new(opts \\ []) do
    %__MODULE__{
      deck: Keyword.get(opts, :deck, []),
      small_blind: Keyword.get(opts, :small_blind, @small_blind),
      big_blind: Keyword.get(opts, :big_blind, @big_blind)
    }
  end

  @doc "Adds a seat, up to six. A mid-hand joiner waits for the next hand."
  def sit(state, username) do
    cond do
      Map.has_key?(state.seats, username) ->
        state

      length(state.order) >= @max_seats ->
        state

      true ->
        %{
          state
          | seats: Map.put(state.seats, username, S.empty_seat()),
            order: state.order ++ [username]
        }
    end
  end

  @doc "Whether `username` currently holds a seat."
  def seated?(state, username), do: Map.has_key?(state.seats, username)

  @doc "Removes a seat; committed chips stay in the pot."
  def leave(state, username) do
    was_actor? = state.actor == username

    state = %{
      state
      | seats: Map.delete(state.seats, username),
        order: List.delete(state.order, username),
        actor: if(was_actor?, do: nil, else: state.actor)
    }

    cond do
      state.phase != :betting -> {state, S.effects()}
      length(S.non_folded(state)) <= 1 -> award_last(state, S.effects())
      was_actor? -> advance_action(state, S.effects())
      true -> {state, S.effects()}
    end
  end

  @doc "Starts a hand. Requires two or more seated players."
  def start(%{phase: phase} = state, balances) when phase in [:waiting, :showdown] do
    if length(state.order) < 2 do
      {:error, "need at least two players"}
    else
      state =
        state
        |> S.reset_hand()
        |> S.rotate_button()
        |> S.hydrate_stacks(balances)
        |> S.deal_holes()

      {state, effects} = S.post_blinds(state)
      {state, effects} = setup_preflop(state, effects)
      {:ok, state, effects}
    end
  end

  def start(_state, _balances), do: {:error, "a hand is already in progress"}

  @doc "Folds the acting seat."
  def fold(state, username) do
    case check_actor(state, username) do
      :ok -> do_fold(state, username)
      error -> error
    end
  end

  defp do_fold(state, username) do
    state = S.update_seat(state, username, &%{&1 | folded: true, acted: true})
    {state, effects} = advance_action(state, S.effects())
    {:ok, state, effects}
  end

  @doc "Checks when there is nothing to call."
  def check(state, username) do
    case check_actor(state, username) do
      :ok -> do_check(state, username)
      error -> error
    end
  end

  defp do_check(state, username) do
    if state.seats[username].committed == state.current_bet do
      state = S.update_seat(state, username, &%{&1 | acted: true})
      {state, effects} = advance_action(state, S.effects())
      {:ok, state, effects}
    else
      {:error, "cannot check"}
    end
  end

  @doc "Matches the current bet, all-in if the stack is short."
  def call(state, username) do
    case check_actor(state, username) do
      :ok -> do_call(state, username)
      error -> error
    end
  end

  defp do_call(state, username) do
    need = state.current_bet - state.seats[username].committed

    if need <= 0 do
      {:error, "nothing to call"}
    else
      need = min(need, state.seats[username].stack)
      state = state |> S.commit(username, need) |> S.mark_acted(username)
      {state, effects} = advance_action(state, S.effects())
      {:ok, state, S.debit(effects, username, need)}
    end
  end

  @doc "Raises the bet to `target`, capped so every live opponent can match."
  def raise_to(state, username, target) when is_number(target) do
    case check_actor(state, username) do
      :ok -> do_raise(state, username, trunc(target))
      error -> error
    end
  end

  @doc "A viewer-specific snapshot for the wire."
  def snapshot(state, viewer, balance),
    do: PokerView.snapshot(state, viewer, balance)

  defp do_raise(state, username, target) do
    me = state.seats[username]
    max_target = min(me.stack + me.committed, S.min_opponent_capacity(state, username))
    target = target |> min(max_target) |> max(0)
    min_target = state.current_bet + state.min_raise

    cond do
      target <= state.current_bet -> {:error, "raise too small"}
      target < min_target and target != max_target -> {:error, "raise too small"}
      true -> apply_raise(state, username, target)
    end
  end

  defp apply_raise(state, username, target) do
    need = target - state.seats[username].committed
    raise_size = target - state.current_bet

    state =
      state
      |> S.commit(username, need)
      |> Map.put(:current_bet, target)
      |> Map.put(:min_raise, max(state.min_raise, raise_size))
      |> S.reset_opponents_acted(username)
      |> S.mark_acted(username)

    {state, effects} = advance_action(state, S.effects())
    {:ok, state, S.debit(effects, username, need)}
  end

  # --- turn flow -----------------------------------------------------

  defp advance_action(state, effects) do
    cond do
      length(S.non_folded(state)) <= 1 ->
        award_last(state, effects)

      S.count_actionable(state) <= 1 ->
        next_street_or_showdown(state, effects)

      S.round_complete?(state) ->
        next_street_or_showdown(state, effects)

      true ->
        {%{state | actor: S.next_actor_after(state, state.actor)} |> S.with_message(), effects}
    end
  end

  defp next_street_or_showdown(%{street: :river} = state, effects), do: showdown(state, effects)

  defp next_street_or_showdown(state, effects) do
    state = S.deal_street(state)

    cond do
      length(S.non_folded(state)) <= 1 -> award_last(state, effects)
      S.count_actionable(state) <= 1 -> run_out(state, effects)
      true -> {%{state | actor: S.next_actor_from_button(state)} |> S.with_message(), effects}
    end
  end

  defp showdown(state, effects) do
    contenders = S.non_folded(state)
    scores = S.hand_scores(state, contenders)

    {_best_user, best} =
      Enum.max_by(scores, fn {_user, score} ->
        {S.category_rank(score.category), score.tiebreak}
      end)

    winners = Enum.filter(contenders, fn user -> PokerHand.compare(scores[user], best) == 0 end)
    amount = S.pot(state)
    state = %{state | phase: :showdown, actor: nil, current_bet: 0, winners: winners}
    {S.with_message(state), S.split_pot(effects, winners, amount)}
  end

  defp award_last(state, effects) do
    [winner] = S.non_folded(state)
    amount = S.pot(state)
    state = %{state | phase: :showdown, actor: nil, current_bet: 0, winners: [winner]}
    {S.with_message(state), S.credit(effects, winner, amount)}
  end

  defp run_out(state, effects), do: showdown(S.refill_community(state), effects)

  defp setup_preflop(state, effects) do
    cond do
      length(S.non_folded(state)) <= 1 ->
        award_last(state, effects)

      S.count_actionable(state) <= 1 ->
        run_out(state, effects)

      true ->
        start = if length(state.order) == 2, do: state.button, else: state.button + 3
        state = %{state | phase: :betting, street: :preflop, actor: S.scan_actor(state, start)}
        {S.with_message(state), effects}
    end
  end

  defp check_actor(%{phase: :betting, actor: actor}, username) when actor == username, do: :ok
  defp check_actor(_state, _username), do: {:error, "not your turn"}
end
