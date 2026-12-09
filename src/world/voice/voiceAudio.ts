const elements = new Map<string, HTMLAudioElement>();

/** Points one hidden audio element at a remote peer's stream. */
export function attachRemoteAudio(id: string, stream: MediaStream): void {
	if (typeof document === "undefined") return;
	detachRemoteAudio(id);

	const audio = document.createElement("audio");
	audio.autoplay = true;
	audio.srcObject = stream;
	audio.dataset.voicePeer = id;
	audio.style.display = "none";
	document.body.append(audio);
	void audio.play().catch(() => {
		// Browsers can defer playback until the next gesture; the stream is
		// already attached and will start once the player interacts.
	});
	elements.set(id, audio);
}

/** Updates a remote peer's proximity volume (0..1). */
export function setRemoteVolume(id: string, volume: number): void {
	const audio = elements.get(id);
	if (!audio) return;
	audio.volume = Math.min(1, Math.max(0, volume));
}

export function detachRemoteAudio(id: string): void {
	const audio = elements.get(id);
	if (!audio) return;
	audio.pause();
	audio.srcObject = null;
	audio.remove();
	elements.delete(id);
}

export function clearRemoteAudio(): void {
	for (const id of [...elements.keys()]) detachRemoteAudio(id);
}
