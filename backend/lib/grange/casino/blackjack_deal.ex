defmodule Grange.Casino.BlackjackDeal do
  @moduledoc """
  Deck handling for `Grange.Casino.Blackjack`.

  Splitting the deck math out keeps the engine module under the size cap and
  the draw/refill logic in one place. A scripted `:deck` is honoured until it
  runs out, then a fresh shuffled deck takes over.
  """

  alias Grange.Casino.Cards

  @doc "Draws one card, reshuffling an empty deck first."
  def draw(state) do
    state = refill(state)
    [card | rest] = state.deck
    {card, %{state | deck: rest}}
  end

  @doc "Draws for the dealer until the house stands."
  def draw_until_stand(state) do
    if Cards.dealer_hits?(state.dealer) do
      {card, state} = draw(state)
      draw_until_stand(%{state | dealer: state.dealer ++ [card]})
    else
      state
    end
  end

  @doc "Builds a player hand."
  def make_hand(wager, from_split \\ false) do
    %{
      cards: [],
      wager: wager,
      doubled: false,
      surrendered: false,
      from_split: from_split,
      done: false,
      result: nil
    }
  end

  defp refill(%{deck: []} = state), do: %{state | deck: Cards.shuffle(Cards.deck())}
  defp refill(state), do: state
end
