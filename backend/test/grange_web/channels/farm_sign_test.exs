defmodule GrangeWeb.FarmSignTest do
  use GrangeWeb.ChannelCase

  alias Grange.{FarmStore, NpcQuest}
  alias GrangeWeb.{ChannelCase, FarmChannel, UserSocket}

  test "sign text is persisted and readable by visitors, but only the owner can edit it" do
    owner = join_farm("SignOwner", "SignOwner")

    assert_reply(
      push(owner, "updateSettings", %{"is_public" => true, "visitor_edit" => true}),
      :ok
    )

    ref = push(owner, "updateSettings", %{"sign_text" => "  Welcome!\nEnjoy the farm.  "})
    assert_reply(ref, :ok, %{farm: %{sign_text: "Welcome!\nEnjoy the farm."}})
    assert_broadcast("farmUpdate", %{farm: %{sign_text: "Welcome!\nEnjoy the farm."}})

    visitor = join_farm("SignVisitor", "SignOwner", "Welcome!\nEnjoy the farm.")

    assert_reply(push(visitor, "updateSettings", %{"sign_text" => ""}), :error, %{
      error: "not your farm"
    })

    assert_reply(
      push(owner, "updateSettings", %{"sign_text" => String.duplicate("a", 161)}),
      :error
    )

    assert_reply(push(owner, "updateSettings", %{"sign_text" => " "}), :ok, %{
      farm: %{sign_text: ""}
    })
  end

  defp join_farm(name, owner, expected_text \\ "") do
    user = ChannelCase.register_user(name)

    FarmStore.ensure(name)
    assert {:ok, _} = NpcQuest.unlock_train(name)

    assert {:ok, %{farm: %{sign_text: ^expected_text}}, channel} =
             socket(UserSocket, user.id, %{user: user})
             |> subscribe_and_join(FarmChannel, "farm:#{owner}")

    channel
  end
end
