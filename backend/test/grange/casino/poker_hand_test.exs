defmodule Grange.Casino.PokerHandTest do
  @moduledoc false
  use ExUnit.Case, async: true

  alias Grange.Casino.PokerHand

  defp c(rank, suit), do: %{rank: rank, suit: suit}

  @suits ~w(hearts diamonds clubs spades)

  # Mixed suits so a run of ranks is a straight, not a flush.
  defp score(ranks) do
    ranks
    |> Enum.with_index()
    |> Enum.map(fn {rank, i} -> c(rank, Enum.at(@suits, rem(i, 4))) end)
    |> PokerHand.evaluate5()
  end

  defp suited(ranks, suit) do
    ranks |> Enum.map(&c(&1, suit)) |> PokerHand.evaluate5()
  end

  test "classifies each category" do
    assert suited(~w(A K Q J 10), "hearts").category == :straightFlush
    assert score(~w(9 9 9 9 2)).category == :quads
    assert score(~w(5 5 5 9 9)).category == :fullHouse
    assert suited(~w(2 4 6 9 J), "spades").category == :flush
    assert score(~w(9 8 7 6 5)).category == :straight
    assert score(~w(9 9 9 4 2)).category == :trips
    assert score(~w(9 9 4 4 2)).category == :twoPair
    assert score(~w(9 9 6 4 2)).category == :pair
    assert score(~w(9 6 4 3 2)).category == :highCard
  end

  test "the wheel is a five-high straight" do
    assert score(~w(A 2 3 4 5)).category == :straight
    assert score(~w(A 2 3 4 5)).tiebreak == [5]
  end

  test "compare orders by category then kickers" do
    assert PokerHand.compare(score(~w(A A A K 2)), score(~w(K K K Q J))) > 0
    assert PokerHand.compare(score(~w(A K Q J 10)), score(~w(A K Q J 9))) > 0
    assert PokerHand.compare(score(~w(9 9 9 4 2)), score(~w(9 9 9 4 2))) == 0
  end

  test "best picks the strongest five of seven" do
    cards = [
      c("A", "hearts"),
      c("K", "hearts"),
      c("Q", "hearts"),
      c("J", "hearts"),
      c("10", "hearts"),
      c("2", "clubs"),
      c("3", "diamonds")
    ]

    assert PokerHand.best(cards).category == :straightFlush
  end
end
