defmodule GrangeWeb.TableChannel do
  @moduledoc """
  A casino table's room (`table:blackjack`/`table:poker`).

  Joining takes a seat on the table GenServer; the join reply carries the
  viewer's snapshot. Every action is relayed to the table, which applies it and
  broadcasts the new state. `handle_out/3` redacts the broadcast per recipient
  so a player only ever receives their own hole cards.

  The casino is server-authoritative: the client renders snapshots and never
  decides a game outcome or moves its own chips.
  """

  use Phoenix.Channel

  alias Grange.Casino.Table

  # Intercepting lets handle_out/3 personalise each broadcast per recipient.
  intercept(["tableUpdate"])

  @tables ~w(blackjack poker)

  @impl true
  def join("table:" <> name, _payload, socket) do
    case socket.assigns[:user] do
      %{username: username} -> join_table(name, username, socket)
      _ -> {:error, %{error: "not logged in"}}
    end
  end

  defp join_table(name, username, socket) do
    if name in @tables do
      case Table.join(name, username) do
        {:ok, snapshot} -> {:ok, %{snapshot: snapshot}, assign(socket, :table, name)}
        {:error, reason} -> {:error, %{error: reason}}
      end
    else
      {:error, %{error: "unknown table"}}
    end
  end

  @impl true
  def handle_in("action", %{"action" => action} = payload, socket) do
    with_table(socket, fn table, username ->
      case Table.action(table, username, action, payload) do
        {:ok, snapshot} -> {:reply, {:ok, %{snapshot: snapshot}}, socket}
        {:error, reason} -> {:reply, {:error, %{error: reason}}, socket}
      end
    end)
  end

  def handle_in("action", _payload, socket) do
    {:reply, {:error, %{error: "invalid action"}}, socket}
  end

  @impl true
  def handle_out("tableUpdate", payload, socket) do
    case socket.assigns[:user] do
      %{username: username} ->
        push(socket, "tableUpdate", %{snapshot: Table.render(payload, username)})
        {:noreply, socket}

      _ ->
        {:noreply, socket}
    end
  end

  @impl true
  def terminate(_reason, socket) do
    case {socket.assigns[:user], socket.assigns[:table]} do
      {%{username: username}, table} when is_binary(table) -> Table.leave(table, username)
      _ -> :ok
    end

    :ok
  end

  defp with_table(socket, handler) do
    case {socket.assigns[:user], socket.assigns[:table]} do
      {%{username: username}, table} when is_binary(table) -> handler.(table, username)
      _ -> {:reply, {:error, %{error: "not seated"}}, socket}
    end
  end
end
