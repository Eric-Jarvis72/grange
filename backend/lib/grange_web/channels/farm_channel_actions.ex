defmodule GrangeWeb.FarmChannelActions do
  @moduledoc "Channel reply helpers for farm, barn, brewery, catalyst, and settings actions."

  alias Grange.{
    BarnStorage,
    Brewing,
    FarmGateActions,
    FarmStore,
    Inventory,
    NpcQuest,
    PlayerItems
  }

  # Farm actions require owner or an enabled visitor-edit flag.
  def act(socket, owner, actor, action) do
    case FarmStore.action(owner, action, actor) do
      {:ok, farm} ->
        {:reply, {:ok, %{seeds: Inventory.seeds(actor), animals: farm.animals}}, socket}

      {:error, reason} ->
        reply = %{error: reason, seeds: Inventory.seeds(actor)}
        {:reply, {:error, reply}, socket}
    end
  end

  def gate_act(socket, owner, action) do
    case FarmGateActions.toggle(owner, action) do
      {:ok, _farm} -> {:reply, :ok, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  def prop_act(socket, owner, action) do
    case FarmStore.prop_action(owner, action) do
      {:ok, _farm} -> {:reply, :ok, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  def brewery_act(socket, owner, action) do
    case Brewing.action(owner, action) do
      {:ok, result} ->
        FarmStore.refresh(owner)
        {:reply, {:ok, result}, socket}

      {:error, reason} ->
        {:reply, {:error, %{error: reason}}, socket}
    end
  end

  def sell(socket, owner, item, count) do
    if Grange.LivestockProduction.product?(item) do
      case Grange.LivestockProduction.sell(owner, item, count) do
        {:ok, balance} -> {:reply, {:ok, %{balance: balance}}, socket}
        {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
      end
    else
      sell_crop(socket, owner, item, count)
    end
  end

  defp sell_crop(socket, owner, item, count) do
    case FarmStore.sell(owner, item, count) do
      {:ok, _farm} -> {:reply, :ok, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  def use_catalyst(socket, owner, item) do
    case FarmStore.use_catalyst(owner, item) do
      {:ok, pending} ->
        {:reply, {:ok, %{pending: pending, items: PlayerItems.map(owner)}}, socket}

      {:error, reason} ->
        {:reply, {:error, %{error: reason, items: PlayerItems.map(owner)}}, socket}
    end
  end

  def sell_to_npc(socket, owner, item) do
    case NpcQuest.sell(owner, item) do
      {:ok, result} ->
        # The trade removes produce from the barn, so refresh the room.
        FarmStore.refresh(owner)
        {:reply, {:ok, result}, socket}

      {:error, reason} ->
        {:reply, {:error, %{error: reason}}, socket}
    end
  end

  def barn_act(socket, owner, action) do
    with {:ok, :ok} <- BarnStorage.action(owner, action),
         {:ok, _farm} <- FarmStore.refresh(owner) do
      {:reply, :ok, socket}
    else
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end

  def update_settings(socket, owner, payload) do
    case FarmStore.update_settings(owner, payload) do
      {:ok, farm} -> {:reply, {:ok, %{farm: farm}}, socket}
      {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
    end
  end
end
