import { useEffect } from "react";
import {
	disableVoice,
	enableVoice,
	shutdownVoice,
	toggleVoiceMute,
} from "./voiceController";
import { useVoiceHotkeys } from "./voiceHotkeys";
import { useVoiceStore } from "./voiceStore";
import "./voice.css";

/** Compact voice controls and status while voice is active. */
export function VoiceHud() {
	useVoiceHotkeys();
	const status = useVoiceStore((s) => s.status);
	const muted = useVoiceStore((s) => s.muted);
	const transmitting = useVoiceStore((s) => s.transmitting);
	const peers = useVoiceStore((s) => s.peers);
	const error = useVoiceStore((s) => s.error);

	// Leaving the world releases the microphone.
	useEffect(() => () => shutdownVoice(), []);

	// Enabling voice lives in the pause menu, so the world HUD only appears
	// once there is a live session (or a failure worth surfacing).
	if (status === "off" || status === "requesting" || status === "unsupported") {
		return null;
	}

	if (status === "error") {
		return (
			<div
				className="voice-hud voice-hud-error"
				data-testid="voice-hud"
				data-state="error"
				role="status"
			>
				<span>{error ?? "Voice failed."}</span>
				<button
					type="button"
					className="voice-hud-action"
					data-testid="voice-retry"
					onClick={() => void enableVoice()}
				>
					Retry
				</button>
			</div>
		);
	}

	const label = transmitting ? "Talking" : muted ? "Muted" : "Voice";

	return (
		<div
			className="voice-hud"
			data-testid="voice-hud"
			data-state="live"
			role="status"
		>
			<span
				className={`voice-dot${transmitting ? " voice-dot-live" : ""}`}
				aria-hidden="true"
			/>
			<span className="voice-label" data-testid="voice-status">
				{label}
			</span>
			<span className="voice-count" data-testid="voice-peer-count">
				{peers.length}
			</span>
			<button
				type="button"
				className="voice-hud-action"
				data-testid="voice-mute"
				onClick={toggleVoiceMute}
			>
				{muted ? "Unmute" : "Mute"}
			</button>
			<button
				type="button"
				className="voice-hud-action voice-hud-leave"
				data-testid="voice-disable"
				onClick={disableVoice}
			>
				Leave
			</button>
			<span className="voice-hint">Hold V</span>
		</div>
	);
}
