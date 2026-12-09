let listener: { x: number; y: number } | null = null;

/**
 * Records the local avatar's world position for voice proximity attenuation.
 *
 * This module is deliberately dependency-free: both the hub and farm presence
 * loops update it, and the voice controller reads it without importing either
 * scene.
 */
export function setVoiceListener(x: number, y: number): void {
	if (!Number.isFinite(x) || !Number.isFinite(y)) return;
	listener = { x, y };
}

export function getVoiceListener(): { x: number; y: number } | null {
	return listener;
}
