defmodule Grange.StorylineTest do
  @moduledoc false
  use GrangeWeb.ChannelCase

  import Grange.FarmFixtures

  alias Grange.{Accounts, FarmRecord, FarmStore, NpcQuest, Repo}
  alias GrangeWeb.ChannelCase, as: Helper

  setup do
    Accounts.reset()
    reset_farm_state()
    :ok
  end

  test "a new farm starts with has_train false" do
    Helper.register_user("Newbie")
    FarmStore.ensure("Newbie")

    farm = FarmStore.view("Newbie")
    refute farm.has_train
    assert NpcQuest.status("Newbie").stage == "intro"
  end

  test "storyline stages advance and unlock_train sets has_train true" do
    Helper.register_user("Player")
    FarmStore.ensure("Player")

    assert {:ok, npc} = NpcQuest.advance_stage("Player", "casino_directed")
    assert npc.stage == "casino_directed"

    assert {:ok, npc2} = NpcQuest.advance_stage("Player", "poker_won")
    assert npc2.stage == "poker_won"

    assert {:ok, %{farm: farm, npc: npc3}} = NpcQuest.unlock_train("Player")
    assert farm.has_train
    assert npc3.stage == "unlocked"

    persisted = Repo.get!(FarmRecord, "Player")
    assert persisted.has_train
  end

  test "visitor without train cannot visit public farm" do
    public_farm("Host")
    Helper.register_user("Visitor")
    FarmStore.ensure("Visitor")

    socket =
      signed_socket("Visitor")
      |> subscribe_and_join(GrangeWeb.FarmChannel, "farm:Host")

    assert match?(
             {:error, %{error: "you must obtain the train before visiting other farms"}},
             socket
           )
  end

  defp signed_socket(username) do
    user = Repo.get_by!(Grange.User, username: username)
    socket(GrangeWeb.UserSocket, user.id, %{user: user})
  end
end
