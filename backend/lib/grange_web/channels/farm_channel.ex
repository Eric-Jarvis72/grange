defmodule GrangeWeb.FarmChannel do
  @moduledoc """
  A single farm's room: presence for visitors plus farm actions.

  Owners always join. Strangers may join a public farm read-only, and may act
  only while the owner has enabled visitor editing. Identity comes from the
  session, never the client, and the persisted settings are re-checked on every
  action so revoking edit permission takes effect immediately.

  Admins may also rearrange props on any farm, and the owner manages the barn
  through the `barnAction` event.
  """

  use Phoenix.Channel

  import GrangeWeb.FarmChannelAuth

  # Chat is the one event that must be filtered per socket: a visitor whose
  # presence is paused (standing in town) keeps the channel for owner-only
  # actions but must not hear the farm. Other events are pushed automatically.
  intercept(["chat"])

  alias Grange.{
    Accounts,
    BarnStorage,
    Brewing,
    Chat,
    FarmGateActions,
    FarmPresence,
    FarmProps,
    FarmSettings,
    FarmStore,
    Inventory,
    NpcQuest,
    PlayerItems,
    SleepVotes,
    WorldPosition
  }

  alias GrangeWeb.Presence

  # A client sends at ~10 Hz; this only guards against abusive or buggy loops.
  @min_move_interval_ms 50
  @min_emote_interval_ms 500
  @emotes ~w(wave cheer dance sit sleep shrug)

  @impl true
  def join("farm:" <> owner, _payload, socket) do
    case socket.assigns[:user] do
      %{username: username} = user ->
        join_farm(owner, username, user, socket)

      _ ->
        {:error, %{error: "not logged in"}}
    end
  end

  defp join_farm(owner, username, user, socket) do
    # Every account that can act needs its own farm row first: inventory and
    # barn rows reference `farms.owner`, and a visitor may plant with seeds.
    FarmStore.ensure(username)

    # Admins join any farm so they can rearrange buildings anywhere. Re-read the
    # flag from the database instead of trusting anything copied onto the socket.
    admin? = Accounts.admin?(Map.get(user, :id))

    cond do
      not FarmStore.has_farm?(owner) ->
        {:error, %{error: "Farm not found"}}

      username != owner and not admin? and not FarmSettings.public?(owner) ->
        {:error, %{error: "farm is private"}}

      true ->
        FarmPresence.join(owner, username)
        track(username, owner, nil, nil)
        send(self(), :after_join)

        socket =
          socket
          |> assign(:owner, owner)
          |> assign(:chat_active, true)
          |> assign(:chat_sent_at, [])

        {:ok, %{farm: FarmStore.view(owner), npc: npc_status(owner, username)}, socket}
    end
  end

  @impl true
  def handle_info(:after_join, socket) do
    push(socket, "presence_state", Presence.list(socket))
    {:noreply, socket}
  end

  @impl true
  def handle_in("farmAction", %{"action" => action}, socket) do
    if is_map(action) and action["kind"] in ["place_animal", "remove_animal"] do
      authorize_owner(socket, fn owner -> act(socket, owner, owner, action) end)
    else
      authorize_edit(socket, fn owner, actor -> act(socket, owner, actor, action) end)
    end
  end

  @impl true
  def handle_in("gateAction", %{"action" => action}, socket) do
    case socket.assigns[:user] do
      nil -> {:reply, {:error, %{error: "not logged in"}}, socket}
      _user -> gate_act(socket, socket.assigns[:owner], action)
    end
  end

  @impl true
  def handle_in("sellProduce", %{"item" => item, "count" => count}, socket) do
    authorize_owner(socket, fn owner -> sell(socket, owner, item, count) end)
  end

  @impl true
  def handle_in("useCatalyst", %{"item" => item}, socket) when is_binary(item) do
    authorize_owner(socket, fn owner -> use_catalyst(socket, owner, item) end)
  end

  def handle_in("useCatalyst", _payload, socket),
    do: {:reply, {:error, %{error: "invalid catalyst"}}, socket}

  # The farmhand's quest is owner-only: he stands on the owner's farm and
  # trades from the owner's barn and wallet.
  @impl true
  def handle_in("npcIntroSeen", _payload, socket) do
    authorize_owner(socket, fn owner ->
      {:reply, {:ok, %{npc: NpcQuest.intro_seen(owner)}}, socket}
    end)
  end

  @impl true
  def handle_in("npcSell", %{"item" => item}, socket) do
    authorize_owner(socket, fn owner -> sell_to_npc(socket, owner, item) end)
  end

  def handle_in("npcSell", _payload, socket),
    do: {:reply, {:error, %{error: "invalid trade"}}, socket}

  @impl true
  def handle_in("farmPropAction", %{"action" => action}, socket) do
    if FarmProps.owner_only?(action) do
      authorize_owner(socket, fn owner -> prop_act(socket, owner, action) end)
    else
      authorize_prop(socket, fn owner -> prop_act(socket, owner, action) end)
    end
  end

  @impl true
  def handle_in("breweryAction", %{"action" => action}, socket) do
    authorize_owner(socket, fn owner -> brewery_act(socket, owner, action) end)
  end

  @impl true
  def handle_in("barnAction", %{"action" => action}, socket) do
    authorize_owner(socket, fn owner -> barn_act(socket, owner, action) end)
  end

  @impl true
  def handle_in("updateSettings", payload, socket) when is_map(payload) do
    authorize_owner(socket, fn owner -> update_settings(socket, owner, payload) end)
  end

  def handle_in("updateSettings", _payload, socket),
    do: {:reply, {:error, %{error: "invalid settings"}}, socket}

  @impl true
  def handle_in("move", %{"x" => x, "y" => y}, socket) do
    user = socket.assigns[:user]
    owner = socket.assigns[:owner]
    now = System.monotonic_time(:millisecond)

    with %{username: username} <- user,
         true <- is_binary(owner),
         true <- throttle_open?(socket.assigns[:last_move_at], now),
         {:ok, {px, py}} <- WorldPosition.clamp_farm(x, y) do
      track(username, owner, px, py)
      {:reply, :ok, assign(socket, :last_move_at, now)}
    else
      _ -> {:reply, {:error, %{error: "move ignored"}}, socket}
    end
  end

  def handle_in("move", _payload, socket),
    do: {:reply, {:error, %{error: "move ignored"}}, socket}

  # Room chat: only this farm's current occupants can hear it. The author comes
  # from the session, and a visitor who travelled into town has presence paused
  # (see `handle_out/3`), so they stop hearing the farm behind them.
  @impl true
  def handle_in("chat", %{"text" => text}, socket), do: handle_chat(text, socket)

  def handle_in("chat", _payload, socket),
    do: {:reply, {:error, %{error: "invalid message"}}, socket}

  # Emotes are cosmetic, like gate toggling: anyone in the room may play one,
  # including visitors when the owner has editing turned off.
  @impl true
  def handle_in("emote", %{"emote" => emote}, socket) do
    user = socket.assigns[:user]
    owner = socket.assigns[:owner]
    now = System.monotonic_time(:millisecond)

    cond do
      not (is_binary(emote) and emote in @emotes) ->
        {:reply, {:error, %{error: "unknown emote"}}, socket}

      is_nil(user) or not is_binary(owner) ->
        {:reply, {:error, %{error: "not logged in"}}, socket}

      not emote_throttle_open?(socket.assigns[:last_emote_at], now) ->
        {:reply, {:error, %{error: "emote ignored"}}, socket}

      true ->
        broadcast(socket, "emote", %{
          name: user.username,
          emote: emote,
          at: System.system_time(:millisecond)
        })

        {:reply, :ok, assign(socket, :last_emote_at, now)}
    end
  end

  def handle_in("emote", _payload, socket) do
    {:reply, {:error, %{error: "unknown emote"}}, socket}
  end

  # Farm presence is paused while the player travels into a hub; the channel
  # stays joined so owner-only actions such as selling produce still work.
  @impl true
  def handle_in("pausePresence", _payload, socket) do
    with %{username: username} <- socket.assigns[:user],
         owner when is_binary(owner) <- socket.assigns[:owner] do
      Presence.untrack(self(), "farm:" <> owner, username)
      {:reply, :ok, assign(socket, :chat_active, false)}
    else
      _ -> {:reply, {:error, %{error: "not logged in"}}, socket}
    end
  end

  @impl true
  def handle_in("resumePresence", _payload, socket) do
    with %{username: username} <- socket.assigns[:user],
         owner when is_binary(owner) <- socket.assigns[:owner] do
      track(username, owner, nil, nil)
      {:reply, :ok, assign(socket, :chat_active, true)}
    else
      _ -> {:reply, {:error, %{error: "not logged in"}}, socket}
    end
  end

  @impl true
  def handle_in("sleep", _payload, socket) do
    with_user(socket, fn owner, username ->
      case SleepVotes.request(owner, username) do
        {:ok, result} -> {:reply, {:ok, %{result: result}}, socket}
        {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
      end
    end)
  end

  @impl true
  def handle_in("sleepVote", %{"decision" => decision}, socket)
      when decision in ["accept", "decline"] do
    with_user(socket, fn owner, username ->
      action = if decision == "accept", do: :accept, else: :decline

      case SleepVotes.vote(owner, username, action) do
        {:ok, _result} -> {:reply, :ok, socket}
        {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
      end
    end)
  end

  def handle_in("sleepVote", _payload, socket),
    do: {:reply, {:error, %{error: "invalid vote"}}, socket}

  # Farm chat is room-scoped, not subscription-scoped: a player whose presence
  # is paused (standing in town) keeps the channel for owner-only actions but
  # must not hear the farm behind them.
  @impl true
  def handle_out("chat", payload, socket) do
    if socket.assigns[:chat_active], do: push(socket, "chat", payload)
    {:noreply, socket}
  end

  defp handle_chat(text, socket) do
    user = socket.assigns[:user]
    owner = socket.assigns[:owner]
    now = System.monotonic_time(:millisecond)

    with %{username: username} <- user,
         true <- is_binary(owner),
         {:ok, line} <- Chat.normalize(text),
         {:ok, sent_at} <- Chat.throttle(socket.assigns[:chat_sent_at] || [], now) do
      broadcast!(socket, "chat", Chat.line_payload(username, line))
      {:reply, :ok, assign(socket, :chat_sent_at, sent_at)}
    else
      {:error, :slow_down} -> {:reply, {:error, %{error: "slow down"}}, socket}
      {:error, reason} when is_binary(reason) -> {:reply, {:error, %{error: reason}}, socket}
      _ -> {:reply, {:error, %{error: "not logged in"}}, socket}
    end
  end

  # Farm actions require owner or an enabled visitor-edit flag.
  defp act(socket, owner, actor, action) do
    case FarmStore.action(owner, action, actor) do
      {:ok, _farm} ->
        {:reply, {:ok, %{seeds: Inventory.seeds(actor)}}, socket}

      {:error, reason} ->
        reply = %{error: reason, seeds: Inventory.seeds(actor)}
        {:reply, {:error, reply}, socket}
    end
  end

  defp gate_act(socket, owner, action) do
    case FarmGateActions.toggle(owner, action) do
      {:ok, _farm} -> {:reply, :ok, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp prop_act(socket, owner, action) do
    case FarmStore.prop_action(owner, action) do
      {:ok, _farm} -> {:reply, :ok, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp brewery_act(socket, owner, action) do
    case Brewing.action(owner, action) do
      {:ok, result} ->
        FarmStore.refresh(owner)
        {:reply, {:ok, result}, socket}

      {:error, reason} ->
        {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp sell(socket, owner, item, count) do
    case FarmStore.sell(owner, item, count) do
      {:ok, _farm} -> {:reply, :ok, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp use_catalyst(socket, owner, item) do
    case FarmStore.use_catalyst(owner, item) do
      {:ok, pending} ->
        {:reply, {:ok, %{pending: pending, items: PlayerItems.map(owner)}}, socket}

      {:error, reason} ->
        {:reply, {:error, %{error: reason, items: PlayerItems.map(owner)}}, socket}
    end
  end

  defp sell_to_npc(socket, owner, item) do
    case NpcQuest.sell(owner, item) do
      {:ok, result} ->
        # The trade removes produce from the barn, so refresh the room.
        FarmStore.refresh(owner)
        {:reply, {:ok, result}, socket}

      {:error, reason} ->
        {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp npc_status(owner, username) when owner == username, do: NpcQuest.status(owner)
  defp npc_status(_owner, _username), do: nil

  defp barn_act(socket, owner, action) do
    with {:ok, :ok} <- BarnStorage.action(owner, action),
         {:ok, _farm} <- FarmStore.refresh(owner) do
      {:reply, :ok, socket}
    else
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp update_settings(socket, owner, payload) do
    case FarmStore.update_settings(owner, payload) do
      {:ok, farm} -> {:reply, {:ok, %{farm: farm}}, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  defp track(username, owner, x, y) do
    topic = "farm:" <> owner
    meta = %{name: username, x: x, y: y, at: System.system_time(:millisecond)}

    case Presence.update(self(), topic, username, meta) do
      {:ok, _ref} -> :ok
      {:error, _reason} -> Presence.track(self(), topic, username, meta)
    end
  end

  defp throttle_open?(nil, _now), do: true
  defp throttle_open?(last, now), do: now - last >= @min_move_interval_ms

  defp emote_throttle_open?(nil, _now), do: true
  defp emote_throttle_open?(last, now), do: now - last >= @min_emote_interval_ms
end
