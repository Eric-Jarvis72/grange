import * as ex from "excalibur";
import { activeEmote, clearEmote } from "./farmerEmoteState";
import { emoteGraphicName } from "./farmerEmotes";
import type { InputVector } from "./InputManager";

/**
 * Farmer sheet: 4 columns x 5 rows of 64x64 frames.
 *
 * Rows are ordered down, up, left, right, mounted. Columns 0-2 are the walk
 * cycle,
 * column 1 is the neutral pose (idle and the inventory preview), and column 3
 * is the one-shot interaction pose. Keep that layout when replacing the
 * placeholder art — `pnpm art:farmer` regenerates it.
 */
export const FARMER_SPRITE_URL =
	"/assets/player_model/Farmer 4-Direction-Sheet.png";
/** Columns in the sheet (walk frames + the action pose). */
export const FARMER_COLUMNS = 4;
/** Walk-cycle frames per row. */
export const FARMER_FRAME_COUNT = 3;
/** Column holding the neutral pose. */
export const FARMER_IDLE_FRAME = 1;
/** Column holding the interaction pose. */
const ACTION_COLUMN = 3;
/** Rows in the sheet, top to bottom (the last one is the seated rider). */
export const FARMER_ROWS = 5;
/** Rows the walking farmer can use. */
const PLAY_ROWS = 4;
/** How long an interaction pose is held before the idle pose returns. */
const ACTION_MS = 220;
/** The seated pose is drawn at full size; the horse is already bigger. */
export const RIDER_SCALE = 1;
/** How far above the horse's feet the rider's feet rest. */
export const RIDER_OFFSET_Y = 40;

const ROW_DOWN = 0;
const ROW_UP = 1;
const ROW_LEFT = 2;
const ROW_RIGHT = 3;
const ROW_MOUNTED = 4;
/** Walk order: mid, step, mid, opposite step. */
const WALK_COLUMNS = [0, 1, 2, 1];

export const farmerImage = new ex.ImageSource(FARMER_SPRITE_URL, {
	filtering: ex.ImageFiltering.Pixel,
});

let sharedSheet: ex.SpriteSheet | null = null;
/** Last row an actor faced, so idling keeps the direction (Stardew style). */
const facing = new WeakMap<ex.Actor, number>();
/** When an actor's interaction pose stops owning the graphic. */
const actionUntil = new WeakMap<ex.Actor, number>();

function sheet(): ex.SpriteSheet {
	sharedSheet ??= ex.SpriteSheet.fromImageSource({
		image: farmerImage,
		grid: {
			rows: FARMER_ROWS,
			columns: FARMER_COLUMNS,
			spriteWidth: 64,
			spriteHeight: 64,
		},
	});
	return sharedSheet;
}

function graphicName(kind: "idle" | "walk" | "act", row: number): string {
	return `${kind}:${row}`;
}

function scaledSprite(column: number, row: number, scale = 1): ex.Sprite {
	const sprite = sheet().getSprite(column, row);
	if (scale !== 1) sprite.scale = ex.vec(scale, scale);
	return sprite;
}

/** Dominant axis wins, so diagonal input never flickers between rows. */
export function farmerRowFor(direction: InputVector): number {
	const absX = Math.abs(direction.x);
	const absY = Math.abs(direction.y);
	if (absX === 0 && absY === 0) return ROW_DOWN;
	if (absX >= absY) return direction.x > 0 ? ROW_RIGHT : ROW_LEFT;
	return direction.y > 0 ? ROW_DOWN : ROW_UP;
}

export function addFarmerGraphics(player: ex.Actor): void {
	facing.set(player, ROW_DOWN);
	const grid = sheet();
	for (let row = 0; row < PLAY_ROWS; row++) {
		player.graphics.add(
			graphicName("idle", row),
			scaledSprite(FARMER_IDLE_FRAME, row),
		);
		player.graphics.add(
			graphicName("act", row),
			scaledSprite(ACTION_COLUMN, row),
		);
		player.graphics.add(
			graphicName("walk", row),
			ex.Animation.fromSpriteSheet(
				grid,
				WALK_COLUMNS.map((column) => row * FARMER_COLUMNS + column),
				140,
			),
		);
	}
	player.graphics.use(graphicName("idle", ROW_DOWN));
}

/**
 * Adds the smaller side-on rider used while a horse is mounted. Horses only
 * face left or right, so the rider reuses those two rows.
 */
export function addRiderGraphics(rider: ex.Actor): void {
	// The mounted row holds two frames per direction: left in columns 0-1,
	// right (mirrored) in columns 2-3.
	const sides: Array<[string, number]> = [
		["left", 0],
		["right", 2],
	];
	for (const [side, base] of sides) {
		rider.graphics.add(
			`ride-idle:${side}`,
			scaledSprite(base, ROW_MOUNTED, RIDER_SCALE),
		);
		rider.graphics.add(
			`ride-walk:${side}`,
			new ex.Animation({
				frames: [0, 1].map((offset) => ({
					graphic: scaledSprite(base + offset, ROW_MOUNTED, RIDER_SCALE),
					duration: 140,
				})),
				strategy: ex.AnimationStrategy.Loop,
			}),
		);
	}
	rider.graphics.use("ride-idle:right");
	rider.graphics.visible = false;
}

/** Shows the matching mounted pose for one frame of riding. */
export function updateRiderGraphics(
	rider: ex.Actor,
	side: "left" | "right",
	moving: boolean,
): void {
	const name = `ride-${moving ? "walk" : "idle"}:${side}`;
	rider.graphics.visible = true;
	if (rider.graphics.current !== rider.graphics.getGraphic(name)) {
		rider.graphics.use(name);
	}
}

/** Plays the one-shot reach pose, e.g. when clicking a tile or pressing E. */
export function playFarmerAction(player: ex.Actor): void {
	actionUntil.set(player, performance.now() + ACTION_MS);
}

export function updateFarmerGraphics(
	player: ex.Actor,
	direction: InputVector,
): void {
	// An emote owns the graphic until it is cleared. Walking cancels it so a
	// sliding avatar never plays a pose, exactly like the local player.
	const emote = activeEmote(player);
	if (emote) {
		if (direction.x !== 0 || direction.y !== 0) {
			clearEmote(player);
		} else {
			const graphic = player.graphics.getGraphic(emoteGraphicName(emote));
			if (graphic && player.graphics.current !== graphic) {
				player.graphics.use(graphic);
			}
			return;
		}
	}

	const moving = direction.x !== 0 || direction.y !== 0;
	if (moving) facing.set(player, farmerRowFor(direction));
	const row = facing.get(player) ?? ROW_DOWN;

	// The reach pose wins for a moment after a click or interact, unless the
	// player has already started walking away from it.
	if (!moving && (actionUntil.get(player) ?? 0) > performance.now()) {
		const name = graphicName("act", row);
		if (player.graphics.current !== player.graphics.getGraphic(name)) {
			player.graphics.use(name);
		}
		return;
	}

	const name = graphicName(moving ? "walk" : "idle", row);
	if (player.graphics.current !== player.graphics.getGraphic(name)) {
		player.graphics.use(name);
	}
}

/** Stops an actor and shows its idle/emote pose while an overlay owns input. */
export function freezeFarmer(player: ex.Actor): void {
	player.vel = ex.Vector.Zero;
	updateFarmerGraphics(player, { x: 0, y: 0 });
}
