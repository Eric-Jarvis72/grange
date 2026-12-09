defmodule Grange.VoiceConfigTest do
  @moduledoc false
  use ExUnit.Case, async: false

  alias Grange.VoiceConfig

  setup do
    original = Application.get_env(:grange, :voice)
    on_exit(fn -> Application.put_env(:grange, :voice, original) end)
    :ok
  end

  test "returns STUN servers by default" do
    Application.put_env(:grange, :voice,
      stun_urls: ["stun:example.test"],
      turn_url: nil,
      turn_username: nil,
      turn_credential: nil
    )

    assert VoiceConfig.ice_servers() == [%{urls: ["stun:example.test"]}]
  end

  test "adds a TURN relay with credentials when configured" do
    Application.put_env(:grange, :voice,
      stun_urls: ["stun:example.test"],
      turn_url: "turn:example.test:3478",
      turn_username: "voice-user",
      turn_credential: "voice-secret"
    )

    assert VoiceConfig.ice_servers() == [
             %{urls: ["stun:example.test"]},
             %{
               urls: ["turn:example.test:3478"],
               username: "voice-user",
               credential: "voice-secret"
             }
           ]
  end

  test "omits empty entries" do
    Application.put_env(:grange, :voice, stun_urls: [], turn_url: "")

    assert VoiceConfig.ice_servers() == []
  end
end
