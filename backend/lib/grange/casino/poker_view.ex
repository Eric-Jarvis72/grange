defmodule Grange.Casino.PokerView do
  @moduledoc """
  Builds the per-viewer poker snapshot sent over the wire.

  Kept apart from `Grange.Casino.Poker` so the engine stays focused on betting
  flow and to keep both files under the size cap. Redaction lives here: a seat's
  hole cards are only revealed to their owner (or to everyone at showdown).
  """

  alias Grange.Casino.PokerHand
  alias Grange.Casino.PokerState, as: S

  @doc "A viewer-specific snapshot for the wire."
  def snapshot(state, viewer, balance) do
    me = state.seats[viewer]
    turn? = state.phase == :betting and state.actor == viewer
    committed = if me, do: me.committed, else: 0

    max_raise_to =
      if me, do: min(me.stack + me.committed, S.min_opponent_capacity(state, viewer)), else: 0

    %{
      game: "poker",
      phase: Atom.to_string(state.phase),
      street: Atom.to_string(state.street),
      community: state.community,
      seats: Enum.map(state.order, &seat_view(state, &1, viewer)),
      pot: S.pot(state),
      currentBet: state.current_bet,
      callAmount: if(turn?, do: max(0, state.current_bet - committed), else: 0),
      minRaiseTo: min(state.current_bet + state.min_raise, max_raise_to),
      maxRaiseTo: max_raise_to,
      minPlayers: 2,
      message: state.message,
      winners: state.winners,
      balance: balance,
      canStart: state.phase in [:waiting, :showdown] and length(state.order) >= 2,
      canCheck: turn? and committed == state.current_bet,
      canCall: turn? and committed < state.current_bet,
      canRaise: turn? and max_raise_to > state.current_bet,
      canFold: turn?
    }
  end

  defp seat_view(state, user, viewer) do
    seat = state.seats[user]
    reveal = user == viewer or state.phase == :showdown

    %{
      name: user,
      committed: seat.committed,
      total: seat.total,
      folded: seat.folded,
      allIn: seat.all_in,
      you: user == viewer,
      turn: state.actor == user and state.phase == :betting,
      hole: if(reveal, do: seat.hole, else: nil),
      best: best_category(state, seat, reveal)
    }
  end

  defp best_category(_state, _seat, false), do: nil

  defp best_category(state, seat, true) when length(seat.hole) + length(state.community) >= 5 do
    PokerHand.best(seat.hole ++ state.community).category
  end

  defp best_category(_state, _seat, true), do: nil
end
