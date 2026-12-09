defmodule Grange.Casino.Cards do
  @moduledoc """
  Card primitives for the casino tables.

  Mirrors the client's `src/world/blackjack.ts` so the server and the SPA agree
  on card values and blackjack rules. Cards are plain maps (`%{rank: "A",
  suit: "hearts"}`) so they encode to the wire without conversion, matching the
  `CasinoCard` shape in `shared/casino.ts`.
  """

  @type card :: %{rank: String.t(), suit: String.t()}

  @suits ~w(hearts diamonds clubs spades)
  @ranks ~w(A 2 3 4 5 6 7 8 9 10 J Q K)

  @doc "The standard 52-card deck, one entry per card."
  @spec deck() :: [card]
  def deck do
    for suit <- @suits, rank <- @ranks, do: %{rank: rank, suit: suit}
  end

  @doc "Fisher-Yates shuffle. `rng` is injectable so tests stay deterministic."
  @spec shuffle([card], (-> float())) :: [card]
  def shuffle(cards, rng \\ &:rand.uniform/0) do
    {shuffled, _} =
      cards
      |> List.to_tuple()
      |> then(fn tuple -> {tuple, tuple_size(tuple)} end)
      |> then(&shuffle_loop(&1, rng))

    Tuple.to_list(shuffled)
  end

  defp shuffle_loop({tuple, 0}, _rng), do: {tuple, 0}

  defp shuffle_loop({tuple, i}, rng) do
    j = trunc(rng.() * i)
    tuple = swap(tuple, i - 1, j)
    shuffle_loop({tuple, i - 1}, rng)
  end

  defp swap(tuple, a, b) when a == b, do: tuple

  defp swap(tuple, a, b) do
    tuple
    |> put_elem(a, elem(tuple, b))
    |> put_elem(b, elem(tuple, a))
  end

  @doc "Blackjack value of a single rank (aces count as 11 here)."
  @spec card_value(String.t()) :: 1..11
  def card_value("A"), do: 11
  def card_value(rank) when rank in ~w(10 J Q K), do: 10
  def card_value(rank), do: String.to_integer(rank)

  @doc """
  Totals a hand, demoting aces from 11 to 1 until it fits. `soft` is true while
  an ace is still counted as 11, which drives the dealer's soft-17 rule.
  """
  @spec hand_value([card]) :: {non_neg_integer(), boolean()}
  def hand_value(cards) do
    total = Enum.reduce(cards, 0, fn card, acc -> acc + card_value(card.rank) end)
    aces = Enum.count(cards, &(&1.rank == "A"))
    reduce_aces(total, aces)
  end

  defp reduce_aces(total, aces) when total > 21 and aces > 0,
    do: reduce_aces(total - 10, aces - 1)

  defp reduce_aces(total, aces), do: {total, aces > 0}

  @doc "A two-card 21."
  @spec blackjack?([card]) :: boolean()
  def blackjack?(cards), do: length(cards) == 2 and elem(hand_value(cards), 0) == 21

  @doc "Dealer hits below 17 and on every soft 17."
  @spec dealer_hits?([card]) :: boolean()
  def dealer_hits?(cards) do
    {total, soft} = hand_value(cards)
    total < 17 or (soft and total == 17)
  end

  @doc "Any two cards of equal value may be split."
  @spec splittable?([card]) :: boolean()
  def splittable?([a, b]), do: card_value(a.rank) == card_value(b.rank)
  def splittable?(_cards), do: false
end
