import type { LayoutSlot } from "./inventorySnapshot";
import { ITEMS, type ItemId } from "./items";

export interface DropTargetRef {
	area: "grid" | "hotbar";
	index: number;
}

const preferredDropTargets = new Map<ItemId, DropTargetRef>();

export function setPreferredDropTarget(
	itemId: ItemId,
	target: DropTargetRef,
): void {
	preferredDropTargets.set(itemId, target);
}

export function clearPreferredDropTarget(itemId?: ItemId): void {
	if (itemId) preferredDropTargets.delete(itemId);
	else preferredDropTargets.clear();
}

export function consumePreferredDropTarget(
	itemId: ItemId,
): DropTargetRef | undefined {
	const target = preferredDropTargets.get(itemId);
	if (target) preferredDropTargets.delete(itemId);
	return target;
}

function empty(): LayoutSlot {
	return { itemId: null, count: 0 };
}

/**
 * Places `count` of `itemId` into `nextGrid` / `nextHotbar`, preferring
 * `target` first when provided (if empty or holding the same stackable item),
 * then topping up partial stacks and filling empty slots. Returns the
 * unplaced remainder.
 */
export function placeItemInAreas(
	nextGrid: LayoutSlot[],
	nextHotbar: LayoutSlot[],
	itemId: ItemId,
	count: number,
	target?: DropTargetRef,
): number {
	if (count <= 0) return 0;
	const max = ITEMS[itemId].maxStack;
	let remaining = count;

	if (target) {
		const list = target.area === "grid" ? nextGrid : nextHotbar;
		const slot = list[target.index];
		if (slot) {
			if (!slot.itemId) {
				const take = Math.min(max, remaining);
				list[target.index] = { itemId, count: take };
				remaining -= take;
			} else if (slot.itemId === itemId && max > 1 && slot.count < max) {
				const take = Math.min(max - slot.count, remaining);
				list[target.index] = { itemId, count: slot.count + take };
				remaining -= take;
			}
		}
	}

	const areas: LayoutSlot[][] = [nextHotbar, nextGrid];
	if (max > 1) {
		for (const list of areas) {
			for (let i = 0; i < list.length && remaining > 0; i += 1) {
				const slot = list[i];
				if (slot.itemId === itemId && slot.count < max) {
					const take = Math.min(max - slot.count, remaining);
					list[i] = { itemId, count: slot.count + take };
					remaining -= take;
				}
			}
		}
	}

	for (const list of areas) {
		for (let i = 0; i < list.length && remaining > 0; i += 1) {
			if (!list[i].itemId) {
				const take = Math.min(max, remaining);
				list[i] = { itemId, count: take };
				remaining -= take;
			}
		}
	}

	return remaining;
}

/**
 * Reconciles an authoritative item total with the current stack layout.
 *
 * Unlike a clear-and-place sync, this keeps existing stack positions when the
 * total is unchanged, so split fence, prop, and produce stacks survive a
 * refresh. Extra items fill partial stacks before opening a new slot. A total
 * of zero clears every stack of the item, so an exhausted fence/gate supply
 * leaves the hotbar instead of lingering as a zero-count phantom.
 */
export function reconcileItemCount(
	grid: LayoutSlot[],
	hotbar: LayoutSlot[],
	itemId: ItemId,
	rawCount: number,
	target?: DropTargetRef,
): { grid: LayoutSlot[]; hotbar: LayoutSlot[] } {
	const nextGrid = grid.map((slot) => ({ ...slot }));
	const nextHotbar = hotbar.map((slot) => ({ ...slot }));
	const areas = [nextHotbar, nextGrid];
	const desired = Number.isFinite(rawCount)
		? Math.max(0, Math.floor(rawCount))
		: 0;
	const slots = areas.flat().filter((slot) => slot.itemId === itemId);
	const current = slots.reduce((total, slot) => total + slot.count, 0);

	if (desired === 0) {
		for (const list of areas) {
			for (let index = 0; index < list.length; index += 1) {
				if (list[index].itemId === itemId) list[index] = empty();
			}
		}
		return { grid: nextGrid, hotbar: nextHotbar };
	}

	if (desired === current) {
		return { grid: nextGrid, hotbar: nextHotbar };
	}

	if (desired > current) {
		placeItemInAreas(nextGrid, nextHotbar, itemId, desired - current, target);
	} else {
		let remove = current - desired;
		for (const list of areas) {
			for (let index = 0; index < list.length && remove > 0; index += 1) {
				const slot = list[index];
				if (slot.itemId !== itemId) continue;
				const take = Math.min(slot.count, remove);
				const left = slot.count - take;
				list[index] = left > 0 ? { itemId, count: left } : empty();
				remove -= take;
			}
		}
	}

	return { grid: nextGrid, hotbar: nextHotbar };
}
