defmodule GrangeWeb.FarmChannelAuth do
  @moduledoc """
  Authorization helpers for `GrangeWeb.FarmChannel` events.

  Every helper resolves the actor from the socket assigns, never from the
  payload, and re-reads the persisted farm settings (and the admin flag) on the
  spot so revoking visitor editing blocks the very next action.
  """

  alias Grange.{Accounts, FarmStore}

  @doc """
  Runs `handler.(owner, actor)` for the owner, or for a visitor while the owner
  has visitor editing on. Used by the farming actions.
  """
  def authorize_edit(socket, handler) do
    owner = socket.assigns[:owner]
    user = socket.assigns[:user]

    cond do
      is_nil(user) -> not_logged_in(socket)
      user.username == owner -> handler.(owner, user.username)
      FarmStore.edit_allowed?(owner) -> handler.(owner, user.username)
      true -> not_yours(socket)
    end
  end

  @doc "Runs `handler.(owner)` for the farm owner only (settings, barn, sales)."
  def authorize_owner(socket, handler) do
    owner = socket.assigns[:owner]
    user = socket.assigns[:user]

    cond do
      is_nil(user) -> not_logged_in(socket)
      user.username != owner -> not_yours(socket)
      true -> handler.(owner)
    end
  end

  @doc """
  Runs `handler.(owner)` for the owner, an enabled visitor, or an admin.

  Admins may rearrange props on any farm; the flag is re-read from the
  database here instead of trusting anything copied onto the socket.
  """
  def authorize_prop(socket, handler) do
    owner = socket.assigns[:owner]
    user = socket.assigns[:user]

    cond do
      is_nil(user) -> not_logged_in(socket)
      user.username == owner -> handler.(owner)
      Accounts.admin?(Map.get(user, :id)) -> handler.(owner)
      FarmStore.edit_allowed?(owner) -> handler.(owner)
      true -> not_yours(socket)
    end
  end

  @doc "Runs `handler.(owner, username)` for any signed-in socket in a farm room."
  def with_user(socket, handler) do
    with %{username: username} <- socket.assigns[:user],
         owner when is_binary(owner) <- socket.assigns[:owner] do
      handler.(owner, username)
    else
      _ -> not_logged_in(socket)
    end
  end

  defp not_logged_in(socket), do: {:reply, {:error, %{error: "not logged in"}}, socket}
  defp not_yours(socket), do: {:reply, {:error, %{error: "not your farm"}}, socket}
end
