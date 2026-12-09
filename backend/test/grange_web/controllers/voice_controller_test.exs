defmodule GrangeWeb.VoiceControllerTest do
  @moduledoc false
  use GrangeWeb.ConnCase, async: false

  alias Grange.{Accounts, AuthToken}

  setup do
    Accounts.reset()
    :ok
  end

  defp verified_session do
    {:ok, _user} =
      Accounts.register(%{
        "username" => "Voice-Web",
        "email" => "voice-web@example.test",
        "password" => "harvest-please"
      })

    user = Accounts.find_by_email("voice-web@example.test")
    token = AuthToken.issue(user.id, :verify_email)

    conn =
      build_conn()
      |> put_req_header("content-type", "application/json")
      |> post("/api/auth/verify-email", Jason.encode!(%{"token" => token}))

    assert %{"ok" => true} = json_response(conn, 200)
    conn
  end

  test "requires a session" do
    conn = get(build_conn(), "/api/voice/ice")

    assert %{"ok" => false} = json_response(conn, 401)
  end

  test "returns the ICE server list for a signed-in player" do
    conn = verified_session() |> recycle() |> get("/api/voice/ice")

    assert %{"ok" => true, "iceServers" => servers} = json_response(conn, 200)
    assert Enum.any?(servers, &stun?/1)
  end

  defp stun?(%{"urls" => urls}) when is_list(urls) do
    Enum.any?(urls, &(is_binary(&1) and String.starts_with?(&1, "stun:")))
  end

  defp stun?(_server), do: false
end
