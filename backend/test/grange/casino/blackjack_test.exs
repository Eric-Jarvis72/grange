defmodule Grange.Casino.BlackjackTest do
  @moduledoc false
  use ExUnit.Case, async: true

  alias Grange.Casino.Blackjack

  defp c(rank, suit \\ "hearts"), do: %{rank: rank, suit: suit}

  defp seated(deck, bets) do
    state = Blackjack.new(deck: deck)

    Enum.reduce(bets, state, fn {user, amount}, acc ->
      acc = Blackjack.sit(acc, user)
      {:ok, acc} = Blackjack.set_bet(acc, user, amount)
      acc
    end)
  end

  test "deal debits every wager and a stand resolves the round" do
    state = seated([c("10"), c("9"), c("10"), c("8")], [{"p", 10}])
    {:ok, state, effects} = Blackjack.deal(state, %{"p" => 100})

    assert effects.debits == %{"p" => 10}
    assert state.phase == :play
    assert state.active == {"p", 0}

    {:ok, state, effects} = Blackjack.action(state, "p", :stand)
    assert state.phase == :settled
    assert effects.credits == %{"p" => 20}
  end

  test "a dealer natural ends the round on the deal" do
    state = seated([c("10"), c("9"), c("A"), c("K")], [{"p", 10}])
    {:ok, state, effects} = Blackjack.deal(state, %{"p" => 100})

    assert state.phase == :settled
    assert effects.credits == %{}
    assert Enum.at(state.seats["p"].hands, 0).result == :lose
  end

  test "a player natural pays 3:2" do
    state = seated([c("A"), c("K"), c("10"), c("9")], [{"p", 10}])
    {:ok, state, effects} = Blackjack.deal(state, %{"p" => 100})

    assert state.phase == :settled
    assert effects.credits == %{"p" => 25}
  end

  test "two seats act in order" do
    deck = [c("10"), c("9"), c("10"), c("9"), c("10"), c("8")]
    state = seated(deck, [{"a", 10}, {"b", 10}])
    {:ok, state, _effects} = Blackjack.deal(state, %{"a" => 100, "b" => 100})

    assert state.active == {"a", 0}
    {:ok, state, _} = Blackjack.action(state, "a", :stand)
    assert state.active == {"b", 0}
    {:ok, _state, effects} = Blackjack.action(state, "b", :stand)
    assert effects.credits == %{"a" => 20, "b" => 20}
  end

  test "split makes two hands and debits a second wager" do
    deck = [c("8"), c("8"), c("10"), c("6"), c("3"), c("2"), c("4")]
    state = seated(deck, [{"p", 10}])
    {:ok, state, _} = Blackjack.deal(state, %{"p" => 100})

    {:ok, state, effects} = Blackjack.action(state, "p", :split)
    assert effects.debits == %{"p" => 10}
    assert length(state.seats["p"].hands) == 2
    assert state.active == {"p", 0}
  end

  test "double debits the wager again and stands" do
    deck = [c("5"), c("6"), c("10"), c("9"), c("10")]
    state = seated(deck, [{"p", 10}])
    {:ok, state, _} = Blackjack.deal(state, %{"p" => 100})

    {:ok, state, effects} = Blackjack.action(state, "p", :double)
    assert effects.debits == %{"p" => 10}
    assert effects.credits == %{"p" => 40}
    assert state.phase == :settled
  end

  test "next_hand clears the table back to betting" do
    state = seated([c("10"), c("9"), c("10"), c("8")], [{"p", 10}])
    {:ok, state, _} = Blackjack.deal(state, %{"p" => 100})
    {:ok, state, _} = Blackjack.action(state, "p", :stand)

    state = Blackjack.next_hand(state)
    assert state.phase == :betting
    assert state.seats["p"].bet == 0
    assert state.seats["p"].hands == []
  end

  test "a rejected action moves no chips" do
    state = seated([c("10"), c("9"), c("10"), c("8")], [{"p", 10}])
    {:ok, state, _} = Blackjack.deal(state, %{"p" => 100})

    assert {:error, _} = Blackjack.action(state, "someone-else", :hit)
  end
end
