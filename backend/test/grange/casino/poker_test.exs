defmodule Grange.Casino.PokerTest do
  @moduledoc false
  use ExUnit.Case, async: true

  alias Grange.Casino.{Cards, Poker}

  defp c(rank, suit \\ "hearts"), do: %{rank: rank, suit: suit}

  # Heads-up deck: a = A,K hearts; b = 2 clubs,3 diamonds; board K,7,4,2,9.
  defp heads_up_deck do
    [
      c("A"),
      c("K"),
      c("2", "clubs"),
      c("3", "diamonds"),
      c("K", "spades"),
      c("7", "clubs"),
      c("4", "diamonds"),
      c("2"),
      c("9", "clubs")
    ]
  end

  defp two_seated do
    state = Poker.new(deck: heads_up_deck()) |> Poker.sit("a") |> Poker.sit("b")
    {:ok, state, effects} = Poker.start(state, %{"a" => 1000, "b" => 1000})
    {state, effects}
  end

  test "start posts blinds and puts the small blind first" do
    {state, effects} = two_seated()
    assert effects.debits == %{"b" => 5, "a" => 10}
    assert state.phase == :betting
    assert state.street == :preflop
    assert state.actor == "b"
    assert state.current_bet == 10
  end

  test "a heads-up hand checks down to showdown" do
    {state, _} = two_seated()

    {:ok, state, effects} = Poker.call(state, "b")
    assert effects.debits == %{"b" => 5}
    {:ok, state, _} = Poker.check(state, "a")

    # Flop, turn, river: both check.
    Enum.reduce([1, 2, 3], state, fn _street, acc ->
      {:ok, acc, _} = Poker.check(acc, "a")
      {:ok, acc, _} = Poker.check(acc, "b")
      acc
    end)
    |> then(fn state ->
      assert state.phase == :showdown
      assert state.winners == ["a"]
    end)
  end

  test "folding hands the pot to the other seat" do
    {state, _} = two_seated()
    {:ok, state, effects} = Poker.fold(state, "b")
    assert state.phase == :showdown
    assert state.winners == ["a"]
    assert effects.credits == %{"a" => 15}
  end

  test "a short raise is rejected" do
    {state, _} = two_seated()
    assert {:error, _} = Poker.raise_to(state, "b", 15)
  end

  test "checking while facing a bet is rejected" do
    {state, _} = two_seated()
    assert {:error, _} = Poker.check(state, "b")
  end

  test "three players act from under the gun" do
    state =
      Poker.new(deck: Cards.deck())
      |> Poker.sit("a")
      |> Poker.sit("b")
      |> Poker.sit("c")

    {:ok, state, _} = Poker.start(state, %{"a" => 1000, "b" => 1000, "c" => 1000})
    assert state.actor == "b"
  end

  test "seats cap at six" do
    state = Enum.reduce(1..8, Poker.new(deck: []), fn n, acc -> Poker.sit(acc, "p#{n}") end)
    assert length(state.order) == 6
  end

  test "starting with fewer than two players fails" do
    state = Poker.sit(Poker.new(deck: []), "a")
    assert {:error, _} = Poker.start(state, %{"a" => 100})
  end

  test "snapshot hides other players' hole cards" do
    {state, _} = two_seated()
    view = Poker.snapshot(state, "a", 1000)
    seats = Map.new(view.seats, &{&1.name, &1})
    assert seats["a"].hole != nil
    assert seats["b"].hole == nil
  end
end
