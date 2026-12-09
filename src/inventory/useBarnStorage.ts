import { useEffect, useState } from "react";
import { useGameStore } from "../store";
import { emitBarnAction } from "../world/barnSocket";
import {
	BARN_ITEM_LIMIT,
	type BarnEntry,
	type BarnLayout,
	EMPTY_STORAGE,
	isBarnStorable,
	isFarmMirroredItem,
	loadBarnLayout,
	placeInBarnLayout,
	reconcileBarnLayout,
	saveBarnLayout,
	swapBarnLayout,
} from "./barnStorage";
import {
	freeSpaceFor,
	type SlotRef,
	useInventoryStore,
} from "./inventoryStore";
import { clearPreferredDropTarget, setPreferredDropTarget } from "./itemCounts";
import { getItemDef, type ItemId } from "./items";

export interface BarnStorageControls {
	message: string | null;
	slots: (BarnEntry | null)[];
	/** Stores the stack in one player inventory slot, optionally at a target barn slot. */
	depositFrom: (ref: SlotRef, targetIndex?: number) => void;
	/** Takes as much of a stored item as the inventory can hold, optionally into a target slot. */
	withdraw: (item: ItemId, target?: SlotRef) => void;
	/** Rearranges a stack within the barn grid. */
	moveBarnSlot: (fromIndex: number, toIndex: number) => void;
}

/**
 * Deposit/withdraw actions for the barn window. The server owns storage, so
 * each move is optimistic locally and reconciled against the `farmUpdate`
 * broadcast; a rejected move restores the player inventory.
 */
export function useBarnStorage(owner: string): BarnStorageControls {
	const storage = useGameStore((s) => s.activeFarm?.storage ?? EMPTY_STORAGE);
	const [message, setMessage] = useState<string | null>(null);
	const [layout, setLayout] = useState<BarnLayout>(() => loadBarnLayout(owner));

	useEffect(() => {
		setLayout(loadBarnLayout(owner));
	}, [owner]);

	const slots = reconcileBarnLayout(layout, storage);

	function updateLayout(next: BarnLayout) {
		setLayout(next);
		saveBarnLayout(owner, next);
	}

	function moveBarnSlot(fromIndex: number, toIndex: number) {
		const materialized = slots.map((entry) => entry?.itemId ?? null);
		updateLayout(swapBarnLayout(materialized, fromIndex, toIndex));
	}

	function depositFrom(ref: SlotRef, targetIndex?: number) {
		const state = useInventoryStore.getState();
		const slot = state[ref.area][ref.index];
		if (!slot?.itemId || slot.count <= 0) return;
		const item = slot.itemId;
		if (!isBarnStorable(item)) {
			setMessage("Buildings stay on the farm.");
			return;
		}
		const room = BARN_ITEM_LIMIT - (storage[item] ?? 0);
		if (room <= 0) {
			setMessage("The barn is full.");
			return;
		}
		const amount = Math.min(slot.count, room);
		if (typeof targetIndex === "number") {
			const materialized = slots.map((entry) => entry?.itemId ?? null);
			updateLayout(placeInBarnLayout(materialized, item, targetIndex));
		}
		state.removeAt(ref, amount);
		emitBarnAction(owner, { kind: "deposit", item, count: amount }, (res) => {
			if (!res.ok) {
				useInventoryStore.getState().addItem(item, amount);
				setMessage(res.error ?? "Could not store the item.");
				return;
			}
			setMessage(`Stored ${amount} × ${getItemDef(item).name}.`);
		});
	}

	function withdraw(item: ItemId, target?: SlotRef) {
		const stored = storage[item] ?? 0;
		if (stored <= 0) return;
		const room = freeSpaceFor(useInventoryStore.getState(), item);
		if (room <= 0) {
			setMessage("Your inventory is full.");
			return;
		}
		const amount = Math.min(stored, room);
		// Farm-mirrored items (produce, livestock, supplies) return to the
		// inventory through the farm broadcast; adding them here too would
		// double the stack.
		const mirrored = isFarmMirroredItem(item);
		if (mirrored && target) {
			setPreferredDropTarget(item, target);
		}
		emitBarnAction(owner, { kind: "withdraw", item, count: amount }, (res) => {
			if (!res.ok) {
				if (mirrored) clearPreferredDropTarget(item);
				setMessage(res.error ?? "Could not take the item.");
				return;
			}
			if (!mirrored) {
				useInventoryStore.getState().addItem(item, amount, target);
			}
			setMessage(`Took ${amount} × ${getItemDef(item).name}.`);
		});
	}

	return { message, slots, depositFrom, withdraw, moveBarnSlot };
}
