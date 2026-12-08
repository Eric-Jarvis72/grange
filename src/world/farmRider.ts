import * as ex from "excalibur";
import { depthForY } from "./depth";
import {
	addRiderGraphics,
	playFarmerAction,
	RIDER_OFFSET_Y,
	updateRiderGraphics,
} from "./farmerSprite";

/** What the mount interaction reports about the horse being ridden. */
export interface RiderSeat {
	pos: ex.Vector;
	side: "left" | "right";
	moving: boolean;
}

/** Builds the hidden rider actor drawn on top of a mounted horse. */
export function createRider(): ex.Actor {
	const rider = new ex.Actor({ width: 32, height: 32, anchor: ex.vec(0.5, 1) });
	addRiderGraphics(rider);
	return rider;
}

/** Places the rider in the saddle, or hides it when nobody is mounted. */
export function followRider(rider: ex.Actor, seat: RiderSeat | null): void {
	if (!seat) {
		rider.graphics.visible = false;
		return;
	}
	rider.pos = ex.vec(seat.pos.x, seat.pos.y - RIDER_OFFSET_Y);
	// Depth comes from the horse's feet, not the rider's (higher) position —
	// otherwise the rider sorts behind the horse and only his hat shows.
	rider.z = depthForY(seat.pos.y) + 1;
	updateRiderGraphics(rider, seat.side, seat.moving);
}

/** Owns the mounted-rider actor: seats it on the horse and hides it otherwise. */
export class FarmRider {
	private readonly rider: ex.Actor;

	constructor(
		scene: ex.Scene,
		private readonly player: ex.Actor,
		private readonly riding: { riderAnchor(): RiderSeat | null },
		private readonly input: { wasPressed(...keys: string[]): boolean },
	) {
		this.rider = createRider();
		scene.add(this.rider);
	}

	/** One frame: follow the saddle and lean into interaction presses. */
	update(): void {
		followRider(this.rider, this.riding.riderAnchor());
		if (this.input.wasPressed("Space", "KeyE", "Enter")) {
			playFarmerAction(this.player);
		}
	}
}
