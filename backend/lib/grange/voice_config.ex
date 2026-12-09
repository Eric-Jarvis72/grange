defmodule Grange.VoiceConfig do
  @moduledoc """
  Builds the ICE server list handed to the browser for WebRTC voice chat.

  STUN is enough for most home networks; a TURN relay is needed when peers sit
  behind strict or symmetric NATs. TURN credentials come from the deploy
  environment and are served per session instead of being baked into the SPA
  bundle, so a leaked bundle cannot leak a relay account.
  """

  @doc "Returns the ICE servers as Jason-serializable maps."
  def ice_servers do
    config = Application.get_env(:grange, :voice, [])

    [stun_server(config), turn_server(config)]
    |> Enum.reject(&is_nil/1)
  end

  defp stun_server(config) do
    urls =
      config
      |> Keyword.get(:stun_urls)
      |> List.wrap()
      |> Enum.filter(&is_binary/1)

    if urls == [], do: nil, else: %{urls: urls}
  end

  defp turn_server(config) do
    case Keyword.get(config, :turn_url) do
      url when is_binary(url) and url != "" ->
        %{
          urls: [url],
          username: Keyword.get(config, :turn_username) || "",
          credential: Keyword.get(config, :turn_credential) || ""
        }

      _ ->
        nil
    end
  end
end
