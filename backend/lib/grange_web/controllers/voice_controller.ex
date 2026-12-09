defmodule GrangeWeb.VoiceController do
  @moduledoc "Serves the WebRTC ICE server list to signed-in players."

  use Phoenix.Controller, formats: [:json]

  alias Grange.{Accounts, VoiceConfig}

  def ice(conn, _params) do
    case Accounts.resolve_token(get_session(conn, :user_token)) do
      {:ok, _user} ->
        json(conn, %{ok: true, iceServers: VoiceConfig.ice_servers()})

      :error ->
        conn |> put_status(:unauthorized) |> json(%{ok: false, error: "not signed in"})
    end
  end
end
