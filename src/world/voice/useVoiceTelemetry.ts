import type { VoiceStatus } from "./voiceStore";
import { useVoiceStore } from "./voiceStore";

export interface VoiceTelemetry {
	attrs: {
		"data-voice-state": VoiceStatus;
		"data-voice-peers": string;
		"data-voice-connected": number;
		"data-voice-speaking": string;
		"data-voice-transmitting": "true" | "false";
	};
}

/**
 * Exposes the voice state as `data-*` attributes for e2e tests and telemetry.
 *
 * Kept out of `FarmMap` so that component stays under the file-size cap.
 */
export function useVoiceTelemetry(): VoiceTelemetry {
	const status = useVoiceStore((s) => s.status);
	const peers = useVoiceStore((s) => s.peers);
	const connected = useVoiceStore((s) => s.connected);
	const speaking = useVoiceStore((s) => s.speaking);
	const transmitting = useVoiceStore((s) => s.transmitting);

	return {
		attrs: {
			"data-voice-state": status,
			"data-voice-peers": peers.map((peer) => peer.name).join(","),
			"data-voice-connected": connected,
			"data-voice-speaking": speaking.join(","),
			"data-voice-transmitting": transmitting ? "true" : "false",
		},
	};
}
