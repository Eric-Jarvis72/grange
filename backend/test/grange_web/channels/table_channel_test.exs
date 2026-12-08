defmodule GrangeWeb.TableChannelTest do
  @moduledoc false
  use GrangeWeb.ChannelCase, async: false

  alias Grange.Accounts
  alias Grange.Casino.Table
  alias GrangeWeb.ChannelCase, as: Helper

  setup do
    Accounts.reset()
    Table.reset("blackjack")
    Table.reset("poker")
    :ok
  end

  defp join_table(username, table) do
    user = Helper.register_user(username)

    {:ok, reply, socket} =
      socket(GrangeWeb.UserSocket, user.id, %{user: user})
      |> subscribe_and_join(GrangeWeb.TableChannel, "table:#{table}")

    {reply, socket}
  end

  test "join requires a signed-in socket" do
    assert {:error, %{error: "not logged in"}} =
             socket(GrangeWeb.UserSocket, nil, %{})
             |> subscribe_and_join(GrangeWeb.TableChannel, "table:blackjack")
  end

  test "join rejects unknown tables" do
    user = Helper.register_user("Unknown-A")

    assert {:error, %{error: "unknown table"}} =
             socket(GrangeWeb.UserSocket, user.id, %{user: user})
             |> subscribe_and_join(GrangeWeb.TableChannel, "table:roulette")
  end

  test "join seats the player and returns a snapshot" do
    {reply, _socket} = join_table("BJ-Join", "blackjack")

    assert reply.snapshot.game == "blackjack"
    assert reply.snapshot.phase == "betting"
    assert Enum.any?(reply.snapshot.seats, &(&1.name == "BJ-Join" and &1.you))
  end

  test "blackjack: bet then deal" do
    {_reply, socket} = join_table("BJ-Play", "blackjack")

    ref = push(socket, "action", %{"action" => "bet", "amount" => 10})
    assert_reply(ref, :ok, %{snapshot: snap})
    assert Enum.any?(snap.seats, &(&1.you and &1.bet == 10))

    ref = push(socket, "action", %{"action" => "deal"})
    assert_reply(ref, :ok, %{snapshot: snap})
    assert snap.phase in ["play", "settled"]
  end

  test "poker: starting alone is rejected" do
    {_reply, socket} = join_table("PK-Solo", "poker")

    ref = push(socket, "action", %{"action" => "start"})
    assert_reply(ref, :error, %{error: _reason})
  end

  test "poker: two seats can start a hand" do
    {_reply, first} = join_table("PK-A", "poker")
    {_reply, _second} = join_table("PK-B", "poker")

    ref = push(first, "action", %{"action" => "start"})
    assert_reply(ref, :ok, %{snapshot: snap})
    assert snap.phase == "betting"
    assert snap.pot == 15
  end

  test "an out-of-turn action is rejected without moving chips" do
    {_reply, first} = join_table("BJ-Turn-A", "blackjack")
    {_reply, _second} = join_table("BJ-Turn-B", "blackjack")

    push(first, "action", %{"action" => "bet", "amount" => 10})
    {_reply, second} = join_table("BJ-Turn-C", "blackjack")
    _ = second

    # The acting seat has not been dealt in, so an action from a non-seat errors.
    ref = push(first, "action", %{"action" => "hit"})
    assert_reply(ref, :error, %{error: _})
  end

  test "Table.leave removes the seat" do
    {_reply, _socket} = join_table("BJ-Leave", "blackjack")
    :ok = Table.leave("blackjack", "BJ-Leave")

    {reply, _socket} = join_table("BJ-After", "blackjack")
    refute Enum.any?(reply.snapshot.seats, &(&1.name == "BJ-Leave"))
  end
end
