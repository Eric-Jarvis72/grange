/** Reads a short error string from a channel reply payload. */
export function reasonOf(payload: unknown): string | undefined {
	if (payload && typeof payload === "object") {
		if ("error" in payload) {
			return String((payload as { error?: unknown }).error);
		}
		if ("reason" in payload) {
			return String((payload as { reason?: unknown }).reason);
		}
	}
	return undefined;
}
