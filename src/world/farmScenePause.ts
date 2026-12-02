import * as ex from "excalibur";
import { updateFarmerGraphics } from "./farmerSprite";
import type { InputManager } from "./InputManager";

/**
 * Freezes the farmer and drops held keys while an overlay owns input.
 *
 * Unpausing only clears queued presses, so a key tapped at the overlay's
 * close button cannot leak into the first live frame.
 */
export function pauseFarmScene(
	input: InputManager | undefined,
	player: ex.Actor,
	paused: boolean,
): void {
	input?.clearPressed();
	if (!paused) return;
	player.vel = ex.vec(0, 0);
	updateFarmerGraphics(player, { x: 0, y: 0 });
}
