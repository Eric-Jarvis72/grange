import { BARN_SLOTS } from "./barnStorage";
import type { BarnDragPayload } from "./dragTypes";
import { GRID_SIZE, HOTBAR_SIZE, type SlotRef } from "./inventoryStore";
import { InventorySlot } from "./InventorySlot";
import type { ItemId } from "./items";
import { StorageSlot } from "./StorageSlot";
import { useBarnStorage } from "./useBarnStorage";

interface Props {
	owner: string;
	onClose: () => void;
}

/**
 * The barn storage container. Drag stacks between the two panels, shift-click
 * a stack in either panel to move it across, or click a storage slot to take
 * it back. The player inventory renders its own slots so the modal is
 * self-contained.
 */
export function BarnWindow({ owner, onClose }: Props) {
	const { message, slots, depositFrom, withdraw, moveBarnSlot } =
		useBarnStorage(owner);

	function onBackdropClick(e: React.MouseEvent) {
		if (e.target === e.currentTarget) onClose();
	}

	function onReceiveBarn(payload: BarnDragPayload, target: SlotRef) {
		withdraw(payload.item as ItemId, target);
	}

	return (
		// biome-ignore lint/a11y/useKeyWithClickEvents: backdrop click is a shortcut; keyboard path is Esc + Close button
		<div
			data-testid="barn-window"
			role="dialog"
			aria-modal="true"
			aria-label="Barn storage"
			className="inv-backdrop"
			onClick={onBackdropClick}
		>
			<div className="inv-modal barn-modal">
				<header className="inv-header">
					<h2>Barn</h2>
					<button
						type="button"
						data-testid="barn-close"
						className="inv-close"
						onClick={onClose}
					>
						Close [Esc]
					</button>
				</header>
				<div className="barn-body">
					<section className="barn-section">
						<h3 className="barn-heading">Storage</h3>
						<section
							data-testid="barn-grid"
							aria-label="Barn storage slots"
							className="inv-grid"
						>
							{Array.from({ length: BARN_SLOTS }, (_, i) => (
								<StorageSlot
									// biome-ignore lint/suspicious/noArrayIndexKey: slot position is the stable, meaningful key
									key={`barn-${i}`}
									index={i}
									itemId={slots[i]?.itemId ?? null}
									count={slots[i]?.count ?? 0}
									onWithdraw={withdraw}
									onDeposit={depositFrom}
									onMoveSlot={moveBarnSlot}
								/>
							))}
						</section>
					</section>
					<section className="barn-section">
						<h3 className="barn-heading">Your inventory</h3>
						<section
							data-testid="barn-player-grid"
							aria-label="Inventory slots"
							className="inv-grid"
						>
							{Array.from({ length: GRID_SIZE }, (_, i) => (
								<InventorySlot
									// biome-ignore lint/suspicious/noArrayIndexKey: grid position is the stable, meaningful key
									key={`barn-grid-${i}`}
									area="grid"
									index={i}
									onReceiveBarn={onReceiveBarn}
									onShiftClick={depositFrom}
								/>
							))}
						</section>
						<section
							data-testid="barn-player-hotbar"
							aria-label="Hotbar slots"
							className="inv-hotbar-row"
						>
							{Array.from({ length: HOTBAR_SIZE }, (_, i) => (
								<InventorySlot
									// biome-ignore lint/suspicious/noArrayIndexKey: hotbar position is the stable, meaningful key
									key={`barn-hotbar-${i}`}
									area="hotbar"
									index={i}
									onReceiveBarn={onReceiveBarn}
									onShiftClick={depositFrom}
								/>
							))}
						</section>
					</section>
				</div>
				<p className="inv-hint barn-hint">
					Shift+click a stack to move it between the barn and your inventory ·
					Shift+E stores the selected hotbar stack · drag stacks between panels
					· click storage to take it back
				</p>
				{message && (
					<p className="barn-message" data-testid="barn-message">
						{message}
					</p>
				)}
			</div>
		</div>
	);
}
