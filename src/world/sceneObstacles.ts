import type { FenceGate } from "../../shared/types";
import { type CasinoAssetKey, casinoProps } from "./casinoData";
import { fenceObstacles, type FenceCoord } from "./fenceData";
import {
	farmBounds,
	MAP_HEIGHT,
	MAP_WIDTH,
	TILE_SIZE,
	type PropKey,
	props,
} from "./mapData";
import { type MarketplacePropKey, marketplaceProps } from "./marketplaceData";
import {
	type PropFootprint,
	propObstacles,
	type WalkObstacle,
} from "./walkCollisions";

export const farmFootprints: Partial<Record<PropKey, PropFootprint>> = {
	farmhouse: { width: 0.9, depth: 130 },
	barn: { width: 0.9, depth: 135 },
	brewery: { width: 0.9, depth: 120 },
	"oak-tree": { width: 0.38, depth: 27 },
	"pine-tree": { width: 0.35, depth: 25 },
	"apple-tree": { width: 0.38, depth: 27 },
	well: { width: 0.76, depth: 55 },
	bench: { width: 0.9, depth: 34 },
	sign: { width: 0.4, depth: 25 },
	barrel: { width: 0.75, depth: 30 },
	crate: { width: 0.8, depth: 30 },
	"starter-train": { width: 0.9, depth: 65 },
};

/** Flowers take up a little ground when placing props, but remain walk-through. */
export const farmPlacementFootprints: Partial<Record<PropKey, PropFootprint>> =
	{
		...farmFootprints,
		daisies: { width: 0.25, depth: 18 },
		marigolds: { width: 0.25, depth: 18 },
		"blue-flowers": { width: 0.25, depth: 18 },
	};

const marketplaceFootprints: Partial<
	Record<MarketplacePropKey, PropFootprint>
> = {
	"seed-shop": { width: 0.9, depth: 115 },
	butcher: { width: 0.85, depth: 84 },
	"produce-stall": { width: 0.9, depth: 110 },
	"game-hall": { width: 0.9, depth: 115 },
	"livestock-pavilion": { width: 0.8, depth: 68 },
	"village-bank": { width: 0.86, depth: 78 },
	"hardware-store": { width: 0.9, depth: 88 },
	realtor: { width: 0.9, depth: 92 },
	"seed-display": { width: 0.85, depth: 45 },
	"produce-cart": { width: 0.85, depth: 55 },
	"notice-board": { width: 0.75, depth: 35 },
	signpost: { width: 0.35, depth: 25 },
	"starter-train": { width: 0.9, depth: 65 },
	"oak-tree": { width: 0.38, depth: 27 },
	"pine-tree": { width: 0.35, depth: 25 },
	barrel: { width: 0.75, depth: 28 },
	crate: { width: 0.8, depth: 28 },
};

const casinoFootprints: Partial<Record<CasinoAssetKey, PropFootprint>> = {
	"wall-panel": { width: 1, depth: 45 },
	"wall-post": { width: 0.8, depth: 55 },
	"poker-table": { width: 0.9, depth: 70 },
	"blackjack-table": { width: 0.9, depth: 70 },
	"roulette-table": { width: 0.9, depth: 70 },
	"chair-front-left": { width: 0.8, depth: 40 },
	"chair-front-right": { width: 0.8, depth: 40 },
	"slot-machine": { width: 0.85, depth: 55 },
	stool: { width: 0.7, depth: 28 },
	"cashier-desk": { width: 0.9, depth: 65 },
	lamp: { width: 0.5, depth: 22 },
	plant: { width: 0.55, depth: 35 },
	sign: { width: 0.55, depth: 25 },
};

export const farmWalkObstacles: WalkObstacle[] = [
	...propObstacles(props, farmFootprints),
	{ left: 0, right: MAP_WIDTH, top: 11 * 64, bottom: MAP_HEIGHT },
];

export const farmPlacementObstacles: WalkObstacle[] = [];

let currentFarmProps = props;
let currentFarmFences: FenceCoord[] = [];
let currentFarmGates: FenceGate[] = [];
let currentFarmLandLevel = 0;
function rebuildFarmObstacles(): void {
	const bounds = farmBounds(currentFarmLandLevel);
	const water = {
		left: bounds.minColumn * TILE_SIZE,
		right: (bounds.maxColumn + 1) * TILE_SIZE,
		top: 11 * TILE_SIZE - 36,
		bottom: MAP_HEIGHT,
	};
	farmWalkObstacles.splice(
		0,
		Infinity,
		...propObstacles(currentFarmProps, farmFootprints),
		...fenceObstacles(currentFarmFences, currentFarmGates),
		water,
	);
	farmPlacementObstacles.splice(
		0,
		Infinity,
		...propObstacles(currentFarmProps, farmPlacementFootprints),
		...fenceObstacles(currentFarmFences, currentFarmGates),
		water,
	);
}

rebuildFarmObstacles();

export function setFarmLandLevel(level: number): void {
	if (currentFarmLandLevel === level) return;
	currentFarmLandLevel = level;
	rebuildFarmObstacles();
}

export function setFarmPropObstacles(next: typeof props): void {
	currentFarmProps = next;
	rebuildFarmObstacles();
}

export function setFarmFenceObstacles(
	coords: FenceCoord[],
	gates: FenceGate[] = [],
): void {
	currentFarmFences = coords;
	currentFarmGates = gates;
	rebuildFarmObstacles();
}

export const marketplaceWalkObstacles = propObstacles(
	marketplaceProps,
	marketplaceFootprints,
);

export const casinoWalkObstacles = propObstacles(casinoProps, casinoFootprints);
