import { beforeEach, describe, expect, it } from "vitest";
import {
	BARN_SLOTS,
	barnEntries,
	emptyBarnLayout,
	isBarnStorable,
	isFarmMirroredItem,
	placeInBarnLayout,
	reconcileBarnLayout,
	swapBarnLayout,
} from "./barnStorage";
import { freeSpaceFor, useInventoryStore } from "./inventoryStore";
import { clearPreferredDropTarget, setPreferredDropTarget } from "./itemCounts";
import { ITEMS } from "./items";

beforeEach(() => {
	useInventoryStore.getState().resetInventory();
});

describe("barn storage model", () => {
	it("lists stored items sorted, dropping empty entries", () => {
		expect(barnEntries({ tomato: 3, "seed-bag": 0, crate: 1 })).toEqual([
			{ itemId: "crate", count: 1 },
			{ itemId: "tomato", count: 3 },
		]);
	});

	it("caps the list to the number of visible slots", () => {
		const storage = Object.fromEntries(
			Array.from({ length: BARN_SLOTS + 6 }, (_, i) => [`item-${i}`, 1]),
		);
		expect(barnEntries(storage)).toHaveLength(BARN_SLOTS);
	});

	it("reports free space across empty and partial stacks", () => {
		const state = useInventoryStore.getState();
		const slots = [...state.hotbar, ...state.grid];
		const seedStack = ITEMS["seed-bag"].maxStack;
		const heldSeeds = slots
			.filter((slot) => slot.itemId === "seed-bag")
			.reduce((sum, slot) => sum + slot.count, 0);
		const emptySlots = slots.filter((slot) => !slot.itemId).length;
		expect(freeSpaceFor(state, "seed-bag")).toBe(
			seedStack - heldSeeds + emptySlots * seedStack,
		);
	});

	it("tracks the barn window and clears it on reset", () => {
		useInventoryStore.getState().setBarnOpen(true);
		expect(useInventoryStore.getState().barnOpen).toBe(true);
		useInventoryStore.getState().resetInventory();
		expect(useInventoryStore.getState().barnOpen).toBe(false);
	});
});

describe("barn storage item rules", () => {
	it("refuses to store placed buildings and decor", () => {
		expect(isBarnStorable("barn")).toBe(false);
		expect(isBarnStorable("brewery")).toBe(false);
		expect(isBarnStorable("oak-tree")).toBe(false);
	});

	it("stores produce, seeds, materials, fish, and tools", () => {
		for (const id of ["tomato", "seed-bag", "nails", "minnow", "hoe"] as const) {
			expect(isBarnStorable(id)).toBe(true);
		}
	});

	it("knows which items the farm broadcast mirrors into the inventory", () => {
		// Adding these locally after a withdrawal would double the stack.
		expect(isFarmMirroredItem("tomato")).toBe(true);
		expect(isFarmMirroredItem("beer")).toBe(true);
		expect(isFarmMirroredItem("cow")).toBe(true);
		expect(isFarmMirroredItem("fence")).toBe(true);
		// These have no farm mirror, so the barn ack must restore them.
		expect(isFarmMirroredItem("seed-bag")).toBe(false);
		expect(isFarmMirroredItem("minnow")).toBe(false);
		expect(isFarmMirroredItem("hoe")).toBe(false);
	});
});

describe("targeted drops in inventory and barn", () => {
	it("places added items directly into the requested grid slot", () => {
		const store = useInventoryStore.getState();
		store.addItem("minnow", 3, { area: "grid", index: 7 });
		expect(useInventoryStore.getState().grid[7]).toEqual({
			itemId: "minnow",
			count: 3,
		});
		expect(useInventoryStore.getState().hotbar[8].itemId).toBeNull();
	});

	it("consumes preferredDropTarget once during mirrored reconciliation without duplicating", () => {
		setPreferredDropTarget("tomato", { area: "grid", index: 4 });
		const store = useInventoryStore.getState();
		store.addItem("tomato", 5);
		expect(useInventoryStore.getState().grid[4]).toEqual({
			itemId: "tomato",
			count: 5,
		});
		// Subsequent add without a preferred target falls back to normal placement.
		store.addItem("wheat", 2);
		expect(useInventoryStore.getState().hotbar[8]).toEqual({
			itemId: "wheat",
			count: 2,
		});
		clearPreferredDropTarget();
	});

	it("places and swaps barn storage slots while keeping server counts authoritative", () => {
		let layout = emptyBarnLayout();
		layout = placeInBarnLayout(layout, "tomato", 11);
		const slots = reconcileBarnLayout(layout, { tomato: 4, wheat: 2 });
		expect(slots[11]).toEqual({ itemId: "tomato", count: 4 });
		expect(slots[0]).toEqual({ itemId: "wheat", count: 2 });

		const materialized = slots.map((s) => s?.itemId ?? null);
		const swapped = swapBarnLayout(materialized, 11, 5);
		const afterSwap = reconcileBarnLayout(swapped, { tomato: 4, wheat: 2 });
		expect(afterSwap[5]).toEqual({ itemId: "tomato", count: 4 });
		expect(afterSwap[11]).toBeNull();
	});
});
