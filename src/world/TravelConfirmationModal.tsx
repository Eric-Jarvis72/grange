import { useEffect } from "react";
import "../pause/pause.css";

interface TravelConfirmationModalProps {
	onConfirm: () => void;
	onClose: () => void;
}

export function TravelConfirmationModal({
	onConfirm,
	onClose,
}: TravelConfirmationModalProps) {
	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (event.code === "Escape") {
				event.preventDefault();
				onClose();
			} else if (event.code === "Enter") {
				event.preventDefault();
				onConfirm();
			}
		}
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [onConfirm, onClose]);

	return (
		<div
			className="pause-overlay"
			data-testid="travel-confirm-modal"
			role="dialog"
			aria-modal="true"
			aria-label="Hub World Travel"
		>
			<div className="pause-card">
				<h2 className="pause-title">HUB WORLD TRAVEL</h2>
				<p className="mt-2 text-sm text-husk text-center">
					The train isn't running yet, but a carriage can take you to the Hub
					World Marketplace.
				</p>
				<p className="mt-2 text-sm font-bold text-cream text-center">
					Do you want to travel to the Hub World?
				</p>
				<div className="mt-6 flex justify-center gap-4">
					<button
						type="button"
						data-testid="confirm-travel"
						onClick={onConfirm}
						className="cursor-pointer rounded border border-barn-red/60 bg-barn-red/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-barn-red transition hover:bg-barn-red/40"
					>
						Travel
					</button>
					<button
						type="button"
						data-testid="cancel-travel"
						onClick={onClose}
						className="cursor-pointer rounded border border-leaf/40 bg-barn px-4 py-2 text-xs font-bold uppercase tracking-wider text-leaf transition hover:bg-leaf/10"
					>
						Stay on Farm
					</button>
				</div>
			</div>
		</div>
	);
}
