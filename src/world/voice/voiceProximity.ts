/** Audible inside this radius; louder voices are fully attenuated here. */
export const VOICE_NEAR_DISTANCE = 80;
/** Silent at and beyond this distance. */
export const VOICE_FAR_DISTANCE = 480;

/**
 * Linear falloff from full volume at `VOICE_NEAR_DISTANCE` to silence at
 * `VOICE_FAR_DISTANCE`. Missing or non-finite distances are treated as audible
 * so a peer is never silently dropped before their first position arrives.
 */
export function proximityGain(distance: number): number {
	if (!Number.isFinite(distance)) return 1;
	if (distance <= VOICE_NEAR_DISTANCE) return 1;
	if (distance >= VOICE_FAR_DISTANCE) return 0;
	return (
		1 -
		(distance - VOICE_NEAR_DISTANCE) /
			(VOICE_FAR_DISTANCE - VOICE_NEAR_DISTANCE)
	);
}
