defmodule Grange.Casino.PokerHand do
  @moduledoc """
  Five-to-seven card poker hand evaluation.

  Mirrors `src/world/pokerHand.ts`; the client and server must agree on
  showdowns. A score is `%{category: atom, tiebreak: [integer]}` and is
  compared by category first, then tiebreakers high to low.
  """

  @categories [
    highCard: 0,
    pair: 1,
    twoPair: 2,
    trips: 3,
    straight: 4,
    flush: 5,
    fullHouse: 6,
    quads: 7,
    straightFlush: 8
  ]

  @rank_value %{
    "A" => 14,
    "K" => 13,
    "Q" => 12,
    "J" => 11,
    "10" => 10,
    "9" => 9,
    "8" => 8,
    "7" => 7,
    "6" => 6,
    "5" => 5,
    "4" => 4,
    "3" => 3,
    "2" => 2
  }

  @doc "Numeric strength of a rank, aces high (2-14)."
  @spec rank_value(String.t()) :: 2..14
  def rank_value(rank), do: Map.fetch!(@rank_value, rank)

  @doc "Human label for a category, e.g. `:twoPair` -> `\"Two pair\"`."
  @spec label(atom()) :: String.t()
  def label(:highCard), do: "High card"
  def label(:pair), do: "Pair"
  def label(:twoPair), do: "Two pair"
  def label(:trips), do: "Three of a kind"
  def label(:straight), do: "Straight"
  def label(:flush), do: "Flush"
  def label(:fullHouse), do: "Full house"
  def label(:quads), do: "Four of a kind"
  def label(:straightFlush), do: "Straight flush"

  @doc "Compares two scores: >0 when `a` wins, <0 when `b` wins, 0 on a tie."
  @spec compare(map(), map()) :: integer()
  def compare(a, b) do
    by_category = category_rank(a.category) - category_rank(b.category)
    if by_category != 0, do: by_category, else: compare_tiebreak(a.tiebreak, b.tiebreak)
  end

  defp compare_tiebreak([], []), do: 0
  defp compare_tiebreak([a | as], [b | bs]) when a == b, do: compare_tiebreak(as, bs)
  defp compare_tiebreak([a | _], [b | _]), do: a - b
  defp compare_tiebreak([a | _], []), do: a
  defp compare_tiebreak([], [b | _]), do: -b

  @doc "Scores exactly five cards."
  @spec evaluate5([map()]) :: map()
  def evaluate5(cards) when length(cards) == 5 do
    values = cards |> Enum.map(&rank_value(&1.rank)) |> Enum.sort(:desc)
    flush? = Enum.all?(cards, &(&1.suit == hd(cards).suit))
    high = straight_high(Map.keys(Enum.frequencies(values)) |> Enum.sort(:desc))

    cond do
      flush? and high > 0 -> %{category: :straightFlush, tiebreak: [high]}
      flush? -> %{category: :flush, tiebreak: values}
      high > 0 -> %{category: :straight, tiebreak: [high]}
      true -> by_counts(values)
    end
  end

  defp by_counts(values) do
    groups = count_groups(values)

    cond do
      match?([{_, 4} | _], groups) -> quads(groups)
      match?([{_, 3}, {_, 2} | _], groups) -> full_house(groups)
      match?([{_, 3} | _], groups) -> trips(groups)
      true -> small_hand(groups, values)
    end
  end

  defp small_hand(groups, values) do
    cond do
      match?([{_, 2}, {_, 2} | _], groups) -> two_pair(groups)
      match?([{_, 2} | _], groups) -> pair(groups)
      true -> %{category: :highCard, tiebreak: values}
    end
  end

  defp count_groups(values) do
    values
    |> Enum.frequencies()
    |> Enum.sort_by(fn {value, count} -> {-count, -value} end)
  end

  defp quads([{quad, 4}, {kicker, _} | _]), do: %{category: :quads, tiebreak: [quad, kicker]}
  defp full_house([{three, 3}, {two, 2} | _]), do: %{category: :fullHouse, tiebreak: [three, two]}

  defp trips([{three, 3} | rest]) do
    %{category: :trips, tiebreak: [three | kickers(rest)]}
  end

  defp two_pair([{hi, 2}, {lo, 2} | rest]) do
    %{category: :twoPair, tiebreak: [hi, lo | kickers(rest)]}
  end

  defp pair([{pair, 2} | rest]) do
    %{category: :pair, tiebreak: [pair | kickers(rest)]}
  end

  defp kickers(groups), do: Enum.map(groups, fn {value, _} -> value end)

  # High card of a five-card straight, or 0 when the ranks are not consecutive.
  defp straight_high([a, _, _, _, e]) when a - e == 4, do: a
  # The wheel: A-2-3-4-5 plays as a five-high straight.
  defp straight_high([14, 5, 4, 3, 2]), do: 5
  defp straight_high(_values), do: 0

  @doc "Best five-card score drawn from five to seven cards."
  @spec best([map()]) :: map()
  def best(cards) when length(cards) >= 5 do
    cards
    |> combinations(5)
    |> Enum.map(&evaluate5/1)
    |> Enum.max_by(fn score -> {category_rank(score.category), score.tiebreak} end)
  end

  defp combinations(list, k), do: combine(list, k)

  defp combine(_list, 0), do: [[]]
  defp combine([], _k), do: []

  defp combine([head | tail], k) do
    with_head = Enum.map(combine(tail, k - 1), &[head | &1])
    with_head ++ combine(tail, k)
  end

  defp category_rank(category), do: Keyword.fetch!(@categories, category)
end
