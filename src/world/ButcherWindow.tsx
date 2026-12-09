import { useEffect, useRef, useState } from "react";
import type { ActiveFarm } from "../../shared/types";
import { type AnimalId, livestockPens } from "./livestockData";
import { livestockProductAction } from "./livestockProductSocket";
import { animalProducts, livestockProducts } from "./livestockProducts";
import "./butcherWindow.css";

export function ButcherWindow({
	farm,
	onClose,
}: {
	farm: ActiveFarm | null;
	onClose: () => void;
}) {
	const dialog = useRef<HTMLDialogElement>(null);
	const [species, setSpecies] = useState<AnimalId | null>(null);
	const [busy, setBusy] = useState(false);
	const [message, setMessage] = useState("");
	const carried = farm?.animals ?? {};
	const recipe =
		species && carried[species] > 0 ? animalProducts[species] : null;
	const meat = recipe && livestockProducts[recipe.meat];

	useEffect(() => {
		dialog.current?.showModal();
	}, []);

	async function confirm() {
		if (!farm || !species || !recipe || busy) return;
		setBusy(true);
		const result = await livestockProductAction(farm.owner, "butcher", species);
		setBusy(false);
		setSpecies(null);
		setMessage(
			result.item
				? `${recipe?.count} × ${livestockProducts[result.item].name} added to your inventory. Sell it at the Produce Stall.`
				: (result.error ?? ""),
		);
	}

	return (
		<dialog
			ref={dialog}
			className="butcher-window"
			aria-label="Butcher shop"
			onKeyDown={(event) => event.stopPropagation()}
			onCancel={(event) => {
				event.preventDefault();
				if (!busy) onClose();
			}}
		>
			<header className="butcher-header">
				<h2>Butcher Shop</h2>
				<button
					className="butcher-close"
					type="button"
					aria-label="Close"
					disabled={busy}
					onClick={onClose}
				>
					×
				</button>
			</header>
			<div className="butcher-body">
				<p>
					{Object.values(carried).some((count) => count > 0)
						? "Choose an animal you brought with you."
						: "Pick up an animal with the shovel and bring it here in your inventory."}
				</p>
				<div className="butcher-grid">
					{livestockPens.map(({ id }) => {
						const quantity = carried[id] ?? 0;
						const offer = animalProducts[id];
						const goods = livestockProducts[offer.meat];
						return (
							<button
								type="button"
								key={id}
								className="butcher-card"
								aria-pressed={species === id}
								disabled={!quantity || busy}
								onClick={() => {
									setSpecies(id);
									setMessage("");
								}}
							>
								<img src={`/assets/farm/animals/${id}/idle-01.webp`} alt="" />
								<span className="butcher-species">{id}</span>
								<span className="butcher-yield">
									<img src={goods.icon} alt="" />
									{offer.count} × {goods.name}
								</span>
								<strong>{offer.count * goods.price} GC</strong>
								<small>{quantity} carried</small>
							</button>
						);
					})}
				</div>
			</div>
			<footer className="butcher-footer">
				<div>
					{species && recipe && meat ? (
						<>
							<strong>
								{recipe.count} × {meat.name} to your inventory ·{" "}
								{recipe.count * meat.price} GC at the Produce Stall
							</strong>
							<p>Confirming uses one {species} from your inventory.</p>
						</>
					) : (
						<p>
							Meat goes into your inventory. Prices show its resale value at the
							Produce Stall.
						</p>
					)}
					{message && <p role="status">{message}</p>}
				</div>
				<button
					className="butcher-confirm"
					type="button"
					disabled={!recipe || busy}
					onClick={() => void confirm()}
				>
					{busy ? "Processing…" : "Confirm order"}
				</button>
			</footer>
		</dialog>
	);
}
