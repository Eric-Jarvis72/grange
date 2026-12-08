import { MAX_INTERACTION_DISTANCE } from "./interaction";

export const TILE_SIZE = 64;
export const MAP_COLUMNS = 18;
export const MAP_ROWS = 12;
export const MAP_WIDTH = MAP_COLUMNS * TILE_SIZE;
export const MAP_HEIGHT = MAP_ROWS * TILE_SIZE;

/**
 * The full farm world, including the scenic land around the original plot.
 * `farmBounds(level)` decides how much of it the player owns and can edit;
 * the final land purchase unlocks all of it. This stays wider than the old
 * 18x12 map so the camera can scroll on a widescreen instead of revealing
 * unreachable decoration.
 */
export const FARM_WORLD_MIN_COLUMN = -6;
export const FARM_WORLD_MAX_COLUMN = 24;
export const FARM_WORLD_MIN_ROW = -4;
export const FARM_WORLD_MAX_ROW = 11;
export const FARM_WORLD_WIDTH =
	(FARM_WORLD_MAX_COLUMN - FARM_WORLD_MIN_COLUMN + 1) * TILE_SIZE;
export const FARM_WORLD_HEIGHT =
	(FARM_WORLD_MAX_ROW - FARM_WORLD_MIN_ROW + 1) * TILE_SIZE;

/**
 * Each purchase expands the farm outward. The final parcel reaches the full
 * world bounds above, so a fully bought farm is walkable and placeable to the
 * edge of the widescreen view.
 */
export const LAND_PRICES = [250, 500, 1000, 2000, 4000] as const;
export function farmBounds(level: number) {
	return {
		minColumn: level >= 5 ? FARM_WORLD_MIN_COLUMN : level >= 2 ? -2 : 0,
		maxColumn: level >= 5 ? FARM_WORLD_MAX_COLUMN : level >= 3 ? 19 : 17,
		minRow: level >= 4 ? FARM_WORLD_MIN_ROW : level >= 1 ? -2 : 0,
		maxRow: FARM_WORLD_MAX_ROW,
	};
}
export function ownsFarmTile(
	column: number,
	row: number,
	level: number,
): boolean {
	const bounds = farmBounds(level);
	return (
		Number.isInteger(column) &&
		Number.isInteger(row) &&
		column >= bounds.minColumn &&
		column <= bounds.maxColumn &&
		row >= bounds.minRow &&
		row <= 9
	);
}

export type TerrainKey =
	| "grass"
	| "grass-tufts"
	| "grass-flowers"
	| "path-horizontal"
	| "path-vertical"
	| "path-cross"
	| "tilled-dry"
	| "tilled-watered"
	| "shore-north"
	| "water";

export type PropKey =
	| "farmhouse"
	| "barn"
	| "oak-tree"
	| "pine-tree"
	| "apple-tree"
	| "well"
	| "bench"
	| "sign"
	| "barrel"
	| "crate"
	| "daisies"
	| "marigolds"
	| "blue-flowers"
	| "brewery"
	| "starter-train";

export type MovablePropKey = Exclude<PropKey, "starter-train">;
export const MOVABLE_PROP_ASSETS: readonly MovablePropKey[] = [
	"farmhouse",
	"barn",
	"well",
	"bench",
	"sign",
	"barrel",
	"crate",
	"oak-tree",
	"pine-tree",
	"apple-tree",
	"daisies",
	"marigolds",
	"blue-flowers",
	"brewery",
];
export const isMovablePropAsset = (asset: string): asset is MovablePropKey =>
	MOVABLE_PROP_ASSETS.includes(asset as MovablePropKey);

/** Props the owning scene animates itself (currently only the train), so the
 * static prop renderers must skip drawing a still copy of them. */
export const ANIMATED_PROPS: ReadonlySet<string> = new Set<string>([
	"starter-train",
]);

export interface MapProp {
	asset: PropKey;
	x: number;
	y: number;
	width: number;
}

const FIELD = { left: 7, right: 11, top: 6, bottom: 8 } as const;

/** The tilled plot the player can work, in map-tile coordinates. */
export const FIELD_GRID = {
	column: FIELD.left,
	row: FIELD.top,
	columns: FIELD.right - FIELD.left + 1,
	rows: FIELD.bottom - FIELD.top + 1,
} as const;

/** Field tile (0-based) to the world position of its center. */
export function fieldTileToWorld(
	column: number,
	row: number,
): { x: number; y: number } {
	return {
		x: (FIELD_GRID.column + column) * TILE_SIZE + TILE_SIZE / 2,
		y: (FIELD_GRID.row + row) * TILE_SIZE + TILE_SIZE / 2,
	};
}

/** World position to a field tile, or null when outside the plot. */
export function worldToFieldTile(
	x: number,
	y: number,
): { x: number; y: number } | null {
	const column = Math.floor(x / TILE_SIZE) - FIELD_GRID.column;
	const row = Math.floor(y / TILE_SIZE) - FIELD_GRID.row;

	if (
		column < 0 ||
		row < 0 ||
		column >= FIELD_GRID.columns ||
		row >= FIELD_GRID.rows
	) {
		return null;
	}

	return { x: column, y: row };
}

export const FARM_PLAYER_SPAWN = { x: 576, y: 620 } as const;
/** How close the owner must stand to the farmhouse to open its settings. */
export const FARM_HOUSE_REACH = 120;
export const FARM_TRAIN_STOP = { x: 810, y: 600 } as const;
export const FARM_TRAIN_ENGINE_STOP = { x: 1070, y: 600 } as const;
/** Where the player steps off when arriving at the farm by train: just above
 * the parked train so they rise out from behind it. */
export const FARM_TRAIN_ARRIVAL_SPAWN = { x: 960, y: 530 } as const;

/** The cart and engine share one continuous boarding area. */
export function isNearFarmTrain(x: number, y: number): boolean {
	const nearestX = Math.max(
		FARM_TRAIN_STOP.x,
		Math.min(x, FARM_TRAIN_ENGINE_STOP.x),
	);
	return (
		Math.hypot(x - nearestX, y - FARM_TRAIN_STOP.y) <= MAX_INTERACTION_DISTANCE
	);
}

/** Edit these rules to redraw the 64px terrain grid. */
export function terrainAt(column: number, row: number): TerrainKey {
	if (row >= 11) return "water";
	if (row === 10) return "shore-north";
	if ((column * 7 + row * 5) % 19 === 0) return "grass-flowers";
	if ((column * 3 + row * 11) % 8 === 0) return "grass-tufts";
	return "grass";
}

/** The water occupies the bottom row; players fish from the shore above it. */
export const WATER_TOP = 11 * TILE_SIZE;

/** How close (world pixels) a player's feet must be to the water to fish. */
export const FISHING_REACH = 56;

/** True when the player is standing close enough to the water to cast a line. */
export function isNearWater(y: number): boolean {
	return y >= WATER_TOP - FISHING_REACH;
}

/** Only grass-family tiles can be hoed. Paths, water, and shore are ignored. */
export function isTillableTile(column: number, row: number): boolean {
	const terrain = terrainAt(column, row);
	return (
		terrain === "grass" ||
		terrain === "grass-tufts" ||
		terrain === "grass-flowers"
	);
}

/**
 * How each prop blocks tools. Fences are flat, so their full displayed rect
 * counts ("rect"). Buildings, trees, and furniture only block the ground
 * row their base stands on ("base") — canopies may overhang hoeable grass.
 * Flowers are decorative and stay tillable ("none"). Future props declare
 * their rule here when they are added.
 */
export type PropBlockingRule = "rect" | "base" | "none";

export const propBlocking: Record<PropKey, PropBlockingRule> = {
	farmhouse: "rect",
	barn: "rect",
	"oak-tree": "base",
	"pine-tree": "base",
	"apple-tree": "base",
	well: "rect",
	bench: "rect",
	sign: "rect",
	barrel: "rect",
	crate: "rect",
	daisies: "base",
	marigolds: "base",
	"blue-flowers": "base",
	brewery: "rect",
	"starter-train": "rect",
};

export const props: MapProp[] = [
	{ asset: "farmhouse", x: 210, y: 260, width: 250 },
	{ asset: "barn", x: 935, y: 270, width: 270 },
	{ asset: "well", x: 200, y: 400, width: 96 },
	{ asset: "bench", x: 305, y: 625, width: 96 },
	{ asset: "sign", x: 395, y: 400, width: 54 },
	{ asset: "barrel", x: 845, y: 332, width: 54 },
	{ asset: "crate", x: 895, y: 336, width: 58 },

	{ asset: "oak-tree", x: 72, y: 170, width: 132 },
	{ asset: "pine-tree", x: 500, y: 165, width: 122 },
	{ asset: "apple-tree", x: 670, y: 190, width: 128 },
	{ asset: "oak-tree", x: 1085, y: 185, width: 130 },
	{ asset: "pine-tree", x: 95, y: 610, width: 120 },
	{ asset: "starter-train", x: 960, y: 625, width: 340 },

	{ asset: "daisies", x: 330, y: 225, width: 52 },
	{ asset: "marigolds", x: 750, y: 225, width: 52 },
	{ asset: "blue-flowers", x: 1015, y: 410, width: 50 },
	{ asset: "daisies", x: 150, y: 475, width: 50 },
];

/** Props bought after the starter layout; they are not part of `props`. */
export const PURCHASABLE_PROP_TEMPLATES: Partial<
	Record<MovablePropKey, MapProp>
> = {
	brewery: { asset: "brewery", x: 0, y: 0, width: 250 },
};

export function propTemplate(asset: MovablePropKey): MapProp | undefined {
	return (
		props.find((prop) => prop.asset === asset) ??
		PURCHASABLE_PROP_TEMPLATES[asset]
	);
}
