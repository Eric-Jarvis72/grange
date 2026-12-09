defmodule GrangeWeb.VoiceChannel do
  @moduledoc """
  WebRTC signaling for one voice room.

  A voice room mirrors the hub or farm the player is standing in
  (`voice:hub:marketplace`, `voice:farm:<owner>`). Joining requires the player
  to be present in the underlying room, so voice cannot be used to eavesdrop on
  an area the player has not entered.

  Presence is keyed by a server-generated per-tab voice id. Signaling is relayed
  as-is except for `from`, which is always taken from the session so a client
  cannot impersonate another voice peer.
  """

  use Phoenix.Channel

  alias GrangeWeb.Presence

  @impl true
  def join("voice:" <> room, _payload, socket) do
    case socket.assigns[:user] do
      %{username: username} ->
        if in_room?(room, username) do
          id = new_id()
          Presence.track(self(), "voice:" <> room, id, %{name: username})
          send(self(), :after_join)

          {:ok, %{id: id, room: room}, assign(socket, :voice_id, id)}
        else
          {:error, %{reason: "not in room"}}
        end

      _ ->
        {:error, %{reason: "not logged in"}}
    end
  end

  def join(_topic, _payload, _socket), do: {:error, %{reason: "unknown room"}}

  @impl true
  def handle_info(:after_join, socket) do
    # The Phoenix Presence client needs this snapshot before it will apply
    # diffs; without it every later diff stays pending.
    push(socket, "presence_state", Presence.list(socket))
    {:noreply, socket}
  end

  @impl true
  def handle_in("signal", %{"to" => to, "signal" => signal}, socket)
      when is_binary(to) and is_map(signal) do
    from = socket.assigns[:voice_id]
    broadcast_from!(socket, "voiceSignal", %{from: from, to: to, signal: signal})
    {:reply, :ok, socket}
  end

  def handle_in("signal", _payload, socket) do
    {:reply, {:error, %{error: "invalid signal"}}, socket}
  end

  @impl true
  def handle_in("speaking", %{"active" => active}, socket) when is_boolean(active) do
    case socket.assigns[:user] do
      %{username: name} ->
        broadcast_from!(socket, "voiceSpeaking", %{
          from: socket.assigns[:voice_id],
          name: name,
          active: active
        })

        {:reply, :ok, socket}

      _ ->
        {:reply, {:error, %{error: "not logged in"}}, socket}
    end
  end

  def handle_in("speaking", _payload, socket) do
    {:reply, {:error, %{error: "invalid speaking"}}, socket}
  end

  defp in_room?(room, username) do
    room |> Presence.list() |> Map.has_key?(username)
  end

  defp new_id do
    :crypto.strong_rand_bytes(9) |> Base.url_encode64(padding: false)
  end
end
