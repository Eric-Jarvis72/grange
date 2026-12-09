defmodule GrangeWeb.VoiceChannelTest do
  @moduledoc false
  use GrangeWeb.ChannelCase

  import Grange.FarmFixtures

  alias Grange.Accounts
  alias GrangeWeb.ChannelCase, as: Helper
  alias GrangeWeb.Presence

  setup do
    Accounts.reset()
    reset_farm_state()
    :ok
  end

  defp signed_socket(username) do
    user = Helper.register_user(username)
    socket(GrangeWeb.UserSocket, user.id, %{user: user})
  end

  # Voice rooms only accept players who are already present in the hub/farm they
  # mirror, so every helper joins the underlying room first.
  defp join_hub_voice(username, area) do
    socket = signed_socket(username)
    {:ok, _reply, socket} = subscribe_and_join(socket, GrangeWeb.HubChannel, "hub:#{area}")
    {:ok, reply, socket} = subscribe_and_join(socket, GrangeWeb.VoiceChannel, "voice:hub:#{area}")
    {reply, socket}
  end

  defp join_farm_voice(username, owner) do
    socket = signed_socket(username)
    # Since the storyline gate landed in main, a visitor needs their own train
    # unlocked before the farm channel will admit them.
    set_farm!(username, land_level: 4, has_train: true)
    {:ok, _reply, socket} = subscribe_and_join(socket, GrangeWeb.FarmChannel, "farm:#{owner}")

    {:ok, reply, socket} =
      subscribe_and_join(socket, GrangeWeb.VoiceChannel, "voice:farm:#{owner}")

    {reply, socket}
  end

  test "join returns a per-tab id and tracks the voice peer" do
    {reply, _socket} = join_hub_voice("Voice-Alice", "marketplace")

    assert is_binary(reply.id)
    assert reply.room == "hub:marketplace"
    assert_push("presence_state", _)

    assert %{metas: [%{name: "Voice-Alice"}]} =
             Presence.get_by_key("voice:hub:marketplace", reply.id)
  end

  test "each tab gets a distinct voice id" do
    user = Helper.register_user("Voice-Tabs")
    socket = socket(GrangeWeb.UserSocket, user.id, %{user: user})
    {:ok, _reply, socket} = subscribe_and_join(socket, GrangeWeb.HubChannel, "hub:casino")

    {:ok, first, _socket} =
      subscribe_and_join(socket, GrangeWeb.VoiceChannel, "voice:hub:casino")

    {:ok, second, _socket} =
      subscribe_and_join(socket, GrangeWeb.VoiceChannel, "voice:hub:casino")

    refute first.id == second.id
  end

  test "join requires the player to be present in the mirrored room" do
    user = Helper.register_user("Voice-Lurker")

    assert {:error, %{reason: "not in room"}} =
             socket(GrangeWeb.UserSocket, user.id, %{user: user})
             |> subscribe_and_join(GrangeWeb.VoiceChannel, "voice:hub:casino")
  end

  test "join requires a signed-in socket" do
    assert {:error, %{reason: "not logged in"}} =
             socket(GrangeWeb.UserSocket, nil, %{})
             |> subscribe_and_join(GrangeWeb.VoiceChannel, "voice:hub:marketplace")
  end

  test "visitors may join a public farm's voice room" do
    public_farm("Voice-Owner")

    {reply, _socket} = join_farm_voice("Voice-Visitor", "Voice-Owner")

    assert reply.room == "farm:Voice-Owner"

    assert %{metas: [%{name: "Voice-Visitor"}]} =
             Presence.get_by_key("voice:farm:Voice-Owner", reply.id)
  end

  test "a private farm's voice room is unreachable" do
    full_farm("Voice-Private")
    user = Helper.register_user("Voice-Outsider")

    assert {:error, %{error: "farm is private"}} =
             socket(GrangeWeb.UserSocket, user.id, %{user: user})
             |> subscribe_and_join(GrangeWeb.FarmChannel, "farm:Voice-Private")

    assert {:error, %{reason: "not in room"}} =
             socket(GrangeWeb.UserSocket, user.id, %{user: user})
             |> subscribe_and_join(GrangeWeb.VoiceChannel, "voice:farm:Voice-Private")
  end

  test "signals are relayed with the server-set sender id" do
    {first, first_socket} = join_hub_voice("Voice-Sender", "marketplace")
    {second, _second_socket} = join_hub_voice("Voice-Receiver", "marketplace")

    ref =
      push(first_socket, "signal", %{
        "to" => second.id,
        "from" => "spoofed",
        "signal" => %{"type" => "offer", "sdp" => "fake-offer"}
      })

    assert_reply(ref, :ok)
    assert_push("voiceSignal", %{from: from, to: to, signal: signal})
    assert from == first.id
    assert to == second.id
    assert signal["type"] == "offer"
  end

  test "malformed signals are rejected" do
    {_reply, socket} = join_hub_voice("Voice-Bad", "casino")

    ref = push(socket, "signal", %{"to" => 42, "signal" => "nope"})
    assert_reply(ref, :error, %{error: "invalid signal"})
  end

  test "speaking broadcasts the server-side sender name" do
    {first, first_socket} = join_hub_voice("Voice-Talker", "marketplace")
    join_hub_voice("Voice-Listener", "marketplace")

    ref = push(first_socket, "speaking", %{"active" => true, "name" => "spoofed"})
    assert_reply(ref, :ok)
    assert_push("voiceSpeaking", %{from: from, name: name, active: active})
    assert from == first.id
    assert name == "Voice-Talker"
    assert active == true
  end

  test "malformed speaking payloads are rejected" do
    {_reply, socket} = join_hub_voice("Voice-NoTalk", "marketplace")

    ref = push(socket, "speaking", %{"active" => "loud"})
    assert_reply(ref, :error, %{error: "invalid speaking"})
  end
end
