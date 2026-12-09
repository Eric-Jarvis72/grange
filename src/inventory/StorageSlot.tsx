import {
	BARN_DRAG_TYPE,
	parseBarnPayload,
	parseSlotRef,
	SLOT_DRAG_TYPE,
} from "./dragTypes";
import type { SlotRef } from "./inventoryStore";
import { getItemDef, type ItemId } from "./items";
import { SlotIcon } from "./SlotIcon";

interface Props {
	index: number;
	itemId: ItemId | null;
	count: number;
	/** Clicking a stored stack takes the whole (or as much as fits) stack back. */
	onWithdraw: (itemId: ItemId) => void;
	/** Dropping a player inventory stack here stores it at this slot. */
	onDeposit: (from: SlotRef, targetIndex: number) => void;
	/** Dropping another barn storage stack here rearranges it. */
	onMoveSlot?: (fromIndex: number, toIndex: number) => void;
}

/** One barn storage slot: click or shift-click to take, or drop a stack to store. */
export function StorageSlot({
	index,
	itemId,
	count,
	onWithdraw,
	onDeposit,
	onMoveSlot,
}: Props) {
	const def = itemId ? getItemDef(itemId) : null;

	function onDragStart(e: React.DragEvent) {
		if (!itemId) {
			e.preventDefault();
			return;
		}
		e.dataTransfer.setData(
			BARN_DRAG_TYPE,
			JSON.stringify({ item: itemId, count, slotIndex: index }),
		);
		e.dataTransfer.effectAllowed = "move";
	}

	function onDragOver(e: React.DragEvent) {
		e.preventDefault();
		e.dataTransfer.dropEffect = "move";
	}

	function onDrop(e: React.DragEvent) {
		e.preventDefault();
		const from = parseSlotRef(e.dataTransfer.getData(SLOT_DRAG_TYPE));
		if (from) {
			onDeposit(from, index);
			return;
		}
		const barn = parseBarnPayload(e.dataTransfer.getData(BARN_DRAG_TYPE));
		if (
			barn &&
			typeof barn.slotIndex === "number" &&
			barn.slotIndex !== index
		) {
			onMoveSlot?.(barn.slotIndex, index);
		}
	}

	return (
		<button
			type="button"
			aria-label={
				def
					? `Take ${def.name}${count > 1 ? ` × ${count}` : ""}`
					: "Empty barn slot"
			}
			data-testid={`barn-slot-${index}`}
			data-item={itemId ?? ""}
			data-count={count}
			title={
				def ? `${def.name} — click or shift-click to take` : "Empty storage slot"
			}
			className={`inv-slot${itemId ? " inv-slot-filled" : ""}`}
			draggable={Boolean(itemId)}
			onDragStart={onDragStart}
			onDragOver={onDragOver}
			onDrop={onDrop}
			onClick={() => itemId && onWithdraw(itemId)}
		>
			<SlotIcon itemId={itemId} />
			{def && count > 1 && <span className="inv-count">{count}</span>}
		</button>
	);
}
