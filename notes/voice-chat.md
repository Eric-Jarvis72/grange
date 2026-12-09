# Voice chat

Voice chat is opt-in, audio-only, and available in the two hub areas
(`marketplace`, `casino`) and on farms. It uses a WebRTC mesh: each browser
connects directly to every other browser in the same room. Phoenix Channels
carry signaling only; audio never goes through the game server.

The feature is deliberately small-scale. A room is expected to hold a handful of
players; there is no SFU, recording, moderation, or per-player deafen.

## Rooms and authorization

A voice room mirrors the room the player is standing in:

| Room | Underlying avatar room |
| --- | --- |
| `voice:hub:marketplace` | `hub:marketplace` |
| `voice:hub:casino` | `hub:casino` |
| `voice:farm:<owner>` | `farm:<owner>` |

`GrangeWeb.VoiceChannel` only admits a signed-in player whose username is
currently in the mirrored room's presence. That means:

- joining a private farm's voice room is impossible unless the player could
  join the farm itself;
- a player cannot tune into a hub they have not entered;
- when the underlying room presence is paused (for example, a farm visit while
  standing in town), the farm voice room is unreachable.

The voice channel tracks presence under a server-generated **per-tab voice id**
with meta `%{name: username}`. The username is only for display; signaling uses
the voice id, so two tabs of one account are distinct peers.

## Signaling events

Everything rides the `voice:<room>` channel.

| Event | Direction | Payload |
| --- | --- | --- |
| `presence_state` / `presence_diff` | server push | standard Phoenix Presence for voice ids |
| `voiceSignal` | server push | `%{from, to, signal}` |
| `voiceSpeaking` | server push | `%{from, name, active}` |

`signal` is one of:

```json
{ "type": "offer",  "sdp": "..." }
{ "type": "answer", "sdp": "..." }
{ "type": "ice",    "candidate": { "candidate": "...", "sdpMid": "...", "...": "..." } }
```

The client sends a `signal` event with `{to, signal}`. The server ignores any
client-supplied `from` and stamps it from the socket's voice id before
broadcasting to the room; the client discards signals not addressed to its own
id.

Push-to-talk also pushes `speaking` with `{active}`. The server stamps `from` and
`name` from the session and broadcasts `voiceSpeaking` to the room, which the
client turns into the small microphone badge above the speaker's avatar.

The join reply is `{id, room}`. The client then attaches a Phoenix `Presence`
instance to the same channel, which supplies the other voice ids and their
usernames.

## Client flow

- `src/world/voice/voiceController.ts` owns the microphone, the peer map, and
  proximity volume. It is registered with `voiceBridge` so `hubClient` and
  `farmSocket` can enter/exit a room without importing the controller (which
  would create a cycle through `socket.ts`).
- Entering a hub (`hubClient.joinHub`) or a farm (`farmSocket.emitVisitFarm`)
  calls `enterVoiceRoom(room, getPeers)`. Travelling to a non-voice room or
  leaving the world tears the channel down. The microphone is only acquired when
  the player clicks **Enable Voice** in the pause menu, so no permission prompt
  appears on load.
- Presence gives the peer list. The controller creates one `RTCPeerConnection`
  per voice id using the WebRTC perfect-negotiation pattern; the smaller voice
  id is the polite side. ICE candidates that arrive before the remote
  description are buffered.
- Remote streams are attached to hidden `<audio>` elements. Their volume is
  driven by the local avatar's distance to the peer's presence position:
  full inside `VOICE_NEAR_DISTANCE` (80 px), silent at `VOICE_FAR_DISTANCE`
  (480 px). Peers without a position yet stay audible so they are never silently
  dropped.
- A peer is removed when its voice presence entry disappears. Presence is
  ephemeral, so a dropped socket cleans up automatically.
- Push-to-talk is **hold V**. `track.enabled` is true only while
  `enabled && !muted && transmitting`; typing in chat or a field, tab blur, or
  visibility changes release the key. A small microphone badge appears above a
  remote avatar while their `voiceSpeaking` flag is active.
- **Enable Voice**, mute, leave, and retry live in the pause menu. The in-world
  HUD only shows an active session (status/count/hold hint) so the controls do
  not clutter play.

## ICE servers

`GET /api/voice/ice` (session required) returns the browser's ICE server list.
Configuration lives in `Grange.VoiceConfig` and is read from application env:

| Env var | Meaning |
| --- | --- |
| `STUN_URLS` | comma-separated STUN URLs (defaults to Google STUN) |
| `TURN_URL` | one TURN URL, e.g. `turn:relay.example.com:3478?transport=udp` |
| `TURN_USERNAME` | TURN username |
| `TURN_CREDENTIAL` | TURN credential |

TURN credentials are served per session instead of being baked into the SPA
bundle, so a leaked bundle does not leak the relay account. `deploy/deploy.sh`
writes each non-empty value into `~/grange.env`; the deploy workflows pass the
matching GitHub secrets.

## Prerequisites

- **HTTPS (or localhost).** `navigator.mediaDevices` only exists in a secure
  context. Production must serve the SPA over HTTPS even though Phoenix listens
  on plain HTTP behind the proxy.
- **TURN for strict NATs.** STUN-only works on many home networks but fails when
  both peers are behind symmetric NATs. Configure a relay before relying on voice
  outside a LAN.
- **Microphone permission.** The browser prompt is triggered by the Enable Voice
  button, not page load.

## Tests

- `backend/test/grange_web/channels/voice_channel_test.exs` covers room
  authorization, per-tab ids, presence tracking, the server-stamped `from`, and
  malformed signals.
- `backend/test/grange/voice_config_test.exs` covers STUN/TURN assembly.
- `backend/test/grange_web/controllers/voice_controller_test.exs` covers the
  authenticated ICE endpoint.
- `src/world/voice/voiceProximity.test.ts` and `voicePeers.test.ts` cover the
  pure attenuation and polite-role rules.
- `e2e/voice.spec.ts` runs two hub players with Chromium's fake microphone,
  enables voice, waits for mutual voice presence and a connected peer, and
  checks push-to-talk and mute/leave.

## Known limits

- Mesh only: every peer connects to every other peer, so bandwidth and CPU grow
  quadratically. Keep rooms small.
- No moderation, mute-other, deafen, push-to-talk rebinding, recording, or
  transcription.
- One voice identity per tab; avatars remain one per username.
- Remote audio can stay silent until the next user gesture if the browser blocks
  autoplay.
