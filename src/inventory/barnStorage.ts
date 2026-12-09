import { isMovablePropAsset } from "../world/mapData";
import { ITEMS, type ItemId } from "./items";

/**
 * The barn storage view model. The server stores a flat map of item id to
 * count, so the client renders it as one slot per stored item.
 */

/** Matches Grange.BarnStorage's caps so the client can pre-trim requests. */
export const BARN_SLOTS = 24;
export const BARN_ITEM_LIMIT = 999;

/** Stable empty map so a missing farm does not re-render on every read. */
export const EMPTY_STORAGE: Record<string, number> = {};

export interface BarnEntry {
	itemId: ItemId;
	count: number;
}

/** Storage entries in a stable order, capped to the visible slot count. */
export function barnEntries(storage: Record<string, number>): BarnEntry[] {
	return Object.entries(storage)
		.filter(([, count]) => count > 0)
		.sort(([a], [b]) => a.localeCompare(b))
		.slice(0, BARN_SLOTS)
		.map(([itemId, count]) => ({ itemId: itemId as ItemId, count }));
}

export type BarnLayout = (ItemId | null)[];

export function emptyBarnLayout(): BarnLayout {
	return Array<ItemId | null>(BARN_SLOTS).fill(null);
}

/**
 * Reconciles a client-side slot layout against the authoritative server
 * storage map: keeps existing slot positions for items still in storage, and
 * places any new items into the first free slots in alphabetical order.
 */
export function reconcileBarnLayout(
	layout: BarnLayout,
	storage: Record<string, number>,
): BarnEntry[] | (BarnEntry | null)[] {
	const next = emptyBarnLayout();
	const seen = new Set<ItemId>();

	for (let i = 0; i < BARN_SLOTS; i += 1) {
		const id = layout[i];
		if (!id || seen.has(id) || (storage[id] ?? 0) <= 0) continue;
		next[i] = id;
		seen.add(id);
	}

	const missing = Object.entries(storage)
		.filter(([id, count]) => count > 0 && !seen.has(id as ItemId))
		.sort(([a], [b]) => a.localeCompare(b))
		.map(([id]) => id as ItemId);

	let cursor = 0;
	for (const id of missing) {
		while (cursor < BARN_SLOTS && next[cursor] !== null) cursor += 1;
		if (cursor >= BARN_SLOTS) break;
		next[cursor] = id;
		seen.add(id);
	}

	return next.map((id) =>
		id ? { itemId: id, count: storage[id] ?? 0 } : null,
	);
}

export function placeInBarnLayout(
	layout: BarnLayout,
	item: ItemId,
	targetIndex: number,
): BarnLayout {
	if (targetIndex < 0 || targetIndex >= BARN_SLOTS) return layout;
	const existing = layout[targetIndex];
	if (existing !== null && existing !== item) return layout;
	const next = layout.map((id) => (id === item ? null : id));
	next[targetIndex] = item;
	return next;
}

export function swapBarnLayout(
	layout: BarnLayout,
	fromIndex: number,
	toIndex: number,
): BarnLayout {
	if (
		fromIndex === toIndex ||
		fromIndex < 0 ||
		fromIndex >= BARN_SLOTS ||
		toIndex < 0 ||
		toIndex >= BARN_SLOTS
	) {
		return layout;
	}
	const next = [...layout];
	[next[fromIndex], next[toIndex]] = [next[toIndex], next[fromIndex]];
	return next;
}

const STORAGE_PREFIX = "grange:barn-layout:";

export function loadBarnLayout(owner: string): BarnLayout {
	try {
		const raw = globalThis.localStorage?.getItem(`${STORAGE_PREFIX}${owner}`);
		if (!raw) return emptyBarnLayout();
		const parsed = JSON.parse(raw);
		if (!Array.isArray(parsed)) return emptyBarnLayout();
		return Array.from({ length: BARN_SLOTS }, (_, i) => {
			const val = parsed[i];
			return typeof val === "string" && val in ITEMS ? (val as ItemId) : null;
		});
	} catch {
		return emptyBarnLayout();
	}
}

export function saveBarnLayout(owner: string, layout: BarnLayout): void {
	try {
		globalThis.localStorage?.setItem(
			`${STORAGE_PREFIX}${owner}`,
			JSON.stringify(layout),
		);
	} catch {
		// Ignore storage quota / SSR errors.
	}
}

/**
 * Buildings and decor keep the farm spot recorded by their `farm_props` row, so
 * storing one would strand it. The server refuses these deposits too.
 */
export function isBarnStorable(itemId: string): boolean {
	return !isMovablePropAsset(itemId);
}

/**
 * Items whose authoritative count the farm broadcast mirrors into the inventory
 * (produce, drinks, livestock, and the farm's fence/gate/sprinkler supply).
 *
 * A withdrawal moves the stack back into that count, so the following
 * `farmUpdate` restores it. Adding it locally as well would double it.
 */
export function isFarmMirroredItem(itemId: ItemId): boolean {
	const kind = ITEMS[itemId].kind;
	return (
		kind === "crop" ||
		kind === "drink" ||
		kind === "animal" ||
		itemId === "fence" ||
		itemId === "gate" ||
		itemId === "sprinkler"
	);
}
