defmodule GrangeWeb.FarmChannelCatalystTest do
  @moduledoc false
  use GrangeWeb.ChannelCase

  import Grange.FarmFixtures

  alias Grange.{Accounts, FarmStore, Inventory, PlayerItems}
  alias GrangeWeb.ChannelCase, as: Helper

  setup do
    Accounts.reset()
    reset_farm_state()
    :ok
  end

  defp join_farm(username, owner) do
    full_farm(username)
    user = Helper.register_user(username)

    socket(GrangeWeb.UserSocket, user.id, %{user: user})
    |> subscribe_and_join(GrangeWeb.FarmChannel, "farm:#{owner}")
  end

  test "the owner can queue an overnight catalyst and gets the item count back" do
    full_farm("Alice")
    PlayerItems.add("Alice", "gilded-dust", 1)
    Inventory.add("Alice", "wheat-seed", 1)

    FarmStore.action("Alice", %{"kind" => "till", "x" => 1, "y" => 1})
    FarmStore.action("Alice", %{"kind" => "plant", "x" => 1, "y" => 1, "crop" => "wheat"})

    {:ok, _reply, socket} = join_farm("Alice", "Alice")

    assert_reply(
      push(socket, "useCatalyst", %{"item" => "gilded-dust"}),
      :ok,
      reply
    )

    assert reply.pending.standard == "wheat"
    assert reply.items["gilded-dust"] == 0
  end

  test "a visitor cannot use a catalyst" do
    editable_farm("Alice")
    FarmStore.ensure("Bob")
    PlayerItems.add("Bob", "gilded-dust", 1)
    {:ok, _reply, socket} = join_farm("Bob", "Alice")

    assert_reply(
      push(socket, "useCatalyst", %{"item" => "gilded-dust"}),
      :error,
      reply
    )

    assert reply.error == "not your farm"
    assert PlayerItems.map("Bob")["gilded-dust"] == 1
  end
end
