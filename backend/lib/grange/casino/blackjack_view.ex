defmodule Grange.Casino.BlackjackView do
  @moduledoc """
  Builds the per-viewer blackjack snapshot sent over the wire.

  Kept apart from `Grange.Casino.Blackjack` so the engine stays focused on game
  flow and both files stay under the size cap. The dealer's hole card is hidden
  during play; only the viewer's own action affordances are computed.
  """

  alias Grange.Casino.Cards

  @max_hands 4

  @doc "A viewer-specific snapshot for the wire."
  def snapshot(state, viewer, balance) do
    hide = state.phase == :play and length(state.dealer) > 1
    dealer = if hide, do: Enum.take(state.dealer, 1), else: state.dealer
    {dealer_total, dealer_soft} = Cards.hand_value(dealer)
    seat = state.seats[viewer]
    turn? = state.phase == :play and match?({^viewer, _}, state.active)
    hand = if turn?, do: Enum.at(seat.hands, elem(state.active, 1))

    %{
      game: "blackjack",
      phase: Atom.to_string(state.phase),
      dealer: dealer,
      dealerHidden: hide,
      dealerTotal: dealer_total,
      dealerSoft: dealer_soft,
      seats: Enum.map(state.order, &seat_view(state, &1, viewer)),
      message: state.message,
      minBet: state.min_bet,
      balance: balance,
      canBet: state.phase == :betting and seat != nil,
      canDeal: can_deal?(state, seat),
      canNextHand: state.phase == :settled and seat != nil,
      canHit: can_hit?(turn?, hand),
      canStand: can_hit?(turn?, hand),
      canDouble: can_double?(turn?, hand, balance),
      canSplit: can_split?(turn?, seat, hand, balance),
      canSurrender: can_surrender?(turn?, seat, hand)
    }
  end

  defp can_hit?(false, _hand), do: false
  defp can_hit?(true, nil), do: false
  defp can_hit?(true, hand), do: not hand.done

  defp can_double?(true, hand, balance) when hand != nil,
    do: length(hand.cards) == 2 and balance >= hand.wager

  defp can_double?(_turn, _hand, _balance), do: false

  defp can_split?(true, seat, hand, balance) when hand != nil do
    Cards.splittable?(hand.cards) and length(seat.hands) < @max_hands and balance >= hand.wager
  end

  defp can_split?(_turn, _seat, _hand, _balance), do: false

  defp can_surrender?(true, seat, hand) when hand != nil do
    length(seat.hands) == 1 and length(hand.cards) == 2 and not hand.doubled
  end

  defp can_surrender?(_turn, _seat, _hand), do: false

  defp seat_view(state, user, viewer) do
    seat = state.seats[user]

    %{
      name: user,
      bet: seat.bet,
      ready: seat.bet >= state.min_bet,
      waiting: seat.waiting,
      active: match?({^user, _}, state.active),
      you: user == viewer,
      hands: Enum.map(seat.hands, &hand_view/1)
    }
  end

  defp hand_view(hand) do
    {total, soft} = Cards.hand_value(hand.cards)

    %{
      cards: hand.cards,
      total: total,
      soft: soft,
      wager: hand.wager,
      result: hand.result && Atom.to_string(hand.result)
    }
  end

  defp can_deal?(%{phase: :betting, order: order, seats: seats, min_bet: min}, seat)
       when seat != nil do
    order != [] and Enum.all?(order, fn user -> seats[user].bet >= min end)
  end

  defp can_deal?(_state, _seat), do: false
end
