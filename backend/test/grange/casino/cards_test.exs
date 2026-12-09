defmodule Grange.Casino.CardsTest do
  @moduledoc false
  use ExUnit.Case, async: true

  alias Grange.Casino.Cards

  defp card(rank, suit \\ "hearts"), do: %{rank: rank, suit: suit}

  test "deck has 52 unique cards" do
    deck = Cards.deck()
    assert length(deck) == 52
    assert length(Enum.uniq(deck)) == 52
  end

  test "shuffle keeps every card" do
    shuffled = Cards.shuffle(Cards.deck(), fn -> 0.5 end)
    assert Enum.sort(shuffled) == Enum.sort(Cards.deck())
  end

  test "shuffle is deterministic for a fixed rng" do
    rng = fn -> 0.42 end
    assert Cards.shuffle(Cards.deck(), rng) == Cards.shuffle(Cards.deck(), rng)
  end

  test "card_value counts faces as ten and aces as eleven" do
    assert Cards.card_value("A") == 11
    assert Cards.card_value("K") == 10
    assert Cards.card_value("10") == 10
    assert Cards.card_value("7") == 7
  end

  test "hand_value demotes aces to stay under 22" do
    assert Cards.hand_value([card("A"), card("K")]) == {21, true}
    assert Cards.hand_value([card("A"), card("A"), card("9")]) == {21, true}
    assert Cards.hand_value([card("A"), card("A"), card("A")]) == {13, true}
    assert Cards.hand_value([card("K"), card("Q")]) == {20, false}
  end

  test "blackjack? only for a two-card 21" do
    assert Cards.blackjack?([card("A"), card("K")])
    refute Cards.blackjack?([card("7"), card("7"), card("7")])
  end

  test "dealer hits below 17 and on soft 17" do
    assert Cards.dealer_hits?([card("10"), card("6")])
    assert Cards.dealer_hits?([card("A"), card("6")])
    refute Cards.dealer_hits?([card("10"), card("7")])
    refute Cards.dealer_hits?([card("A"), card("6"), card("10")])
  end

  test "splittable? compares card value" do
    assert Cards.splittable?([card("10"), card("Q", "spades")])
    assert Cards.splittable?([card("8"), card("8", "clubs")])
    refute Cards.splittable?([card("8"), card("9")])
  end
end
