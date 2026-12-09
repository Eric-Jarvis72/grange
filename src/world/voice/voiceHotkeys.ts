import { useEffect } from "react";
import { isChatComposing } from "../../chat/chatStore";
import { setVoiceTransmitting } from "./voiceController";
import { useVoiceStore } from "./voiceStore";

function typingTarget(target: EventTarget | null): boolean {
	if (!(target instanceof HTMLElement)) return false;
	return (
		target.tagName === "INPUT" ||
		target.tagName === "TEXTAREA" ||
		target.isContentEditable
	);
}

/**
 * Push-to-talk binding: hold V while voice is live.
 *
 * Never transmits while the chat composer or any text field has focus, and
 * releases on blur or when the tab is hidden so the mic cannot stick open.
 */
export function useVoiceHotkeys(): void {
	useEffect(() => {
		const live = () => useVoiceStore.getState().status === "live";

		const down = (event: KeyboardEvent) => {
			if (event.code !== "KeyV" || event.repeat) return;
			if (!live() || isChatComposing() || typingTarget(event.target)) return;
			event.preventDefault();
			setVoiceTransmitting(true);
		};

		const up = (event: KeyboardEvent) => {
			if (event.code === "KeyV") setVoiceTransmitting(false);
		};

		const release = () => setVoiceTransmitting(false);

		window.addEventListener("keydown", down);
		window.addEventListener("keyup", up);
		window.addEventListener("blur", release);
		document.addEventListener("visibilitychange", release);

		return () => {
			window.removeEventListener("keydown", down);
			window.removeEventListener("keyup", up);
			window.removeEventListener("blur", release);
			document.removeEventListener("visibilitychange", release);
			release();
		};
	}, []);
}
