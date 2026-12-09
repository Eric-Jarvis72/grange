const FALLBACK: RTCIceServer[] = [{ urls: ["stun:stun.l.google.com:19302"] }];

let cached: Promise<RTCIceServer[]> | null = null;

/**
 * Loads the ICE server list once per page. TURN credentials live on the server
 * and are fetched with the session cookie, so they never end up in the bundle.
 */
export function loadIceServers(): Promise<RTCIceServer[]> {
	if (!cached) cached = fetchIceServers();
	return cached;
}

async function fetchIceServers(): Promise<RTCIceServer[]> {
	try {
		const res = await fetch("/api/voice/ice", { credentials: "same-origin" });
		if (!res.ok) return FALLBACK;
		const data = (await res.json()) as { iceServers?: unknown };
		if (!Array.isArray(data.iceServers)) return FALLBACK;
		return data.iceServers as RTCIceServer[];
	} catch {
		return FALLBACK;
	}
}
