import { useEffect } from "react";
import type { NpcStage } from "../../shared/types";
import "../pause/pause.css";

interface MarketplaceWaltModalProps {
	stage: NpcStage;
	onClose: () => void;
	onAdvance: () => void;
	onUnlockTrain: () => void;
}

export function MarketplaceWaltModal({
	stage,
	onClose,
	onAdvance,
	onUnlockTrain,
}: MarketplaceWaltModalProps) {
	useEffect(() => {
		function onKeyDown(event: KeyboardEvent) {
			if (event.code === "Escape") {
				event.preventDefault();
				onClose();
			}
		}
		window.addEventListener("keydown", onKeyDown, true);
		return () => window.removeEventListener("keydown", onKeyDown, true);
	}, [onClose]);

	if (stage === "complete") {
		return (
			<div
				className="pause-overlay"
				data-testid="walt-market-modal"
				role="dialog"
				aria-modal="true"
				aria-label="Walt Welcome"
			>
				<div className="pause-card max-w-md">
					<h2 className="pause-title">WALT</h2>
					<p className="mt-3 text-sm text-cream">
						"Welcome to the Hub World Marketplace! To the west you'll find seed
						merchants and produce stalls to trade your crops. To the south lies
						the livestock pavilion and the village bank."
					</p>
					<p className="mt-3 text-sm text-husk">
						"See that grand building up north? That's the Casino. Go on
						in—there's someone at the poker table you ought to meet!"
					</p>
					<div className="mt-6 flex justify-center">
						<button
							type="button"
							data-testid="walt-advance"
							onClick={onAdvance}
							className="cursor-pointer rounded border border-leaf/60 bg-leaf/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-leaf transition hover:bg-leaf/40"
						>
							Head to the Casino
						</button>
					</div>
				</div>
			</div>
		);
	}

	if (stage === "casino_directed") {
		return (
			<div
				className="pause-overlay"
				data-testid="walt-market-modal"
				role="dialog"
				aria-modal="true"
				aria-label="Walt Advice"
			>
				<div className="pause-card max-w-md">
					<h2 className="pause-title">WALT</h2>
					<p className="mt-3 text-sm text-cream">
						"What are you waiting for, partner? Head on into the Casino up
						north. There's a card table with two fellas looking for another
						player!"
					</p>
					<div className="mt-6 flex justify-center">
						<button
							type="button"
							onClick={onClose}
							className="cursor-pointer rounded border border-leaf/60 bg-leaf/20 px-4 py-2 text-xs font-bold uppercase tracking-wider text-leaf transition hover:bg-leaf/40"
						>
							I'm on my way
						</button>
					</div>
				</div>
			</div>
		);
	}

	if (stage === "poker_won") {
		return (
			<div
				className="pause-overlay"
				data-testid="walt-market-modal"
				role="dialog"
				aria-modal="true"
				aria-label="Walt Train Unlock"
			>
				<div className="pause-card max-w-lg">
					<h2 className="pause-title">WALT</h2>
					<p className="mt-3 text-sm text-cream">
						"Well look at that! You won Barnaby's steam train? Shoot, that
						fella's got a terrible gambling problem... but a bet's a bet!"
					</p>
					<p className="mt-3 text-sm text-cream">
						"That train is officially yours now. You can use it to travel
						between the market and your farm, and even visit other players'
						farms across the valley!"
					</p>
					<p className="mt-2 text-xs text-husk">
						"(Down the line, you'll also be able to use it as cargo to move
						things from your farm to the market.)"
					</p>
					<p className="mt-3 text-sm text-leaf font-bold">
						"Take good care of her, partner. See you around the Grange!"
					</p>
					<div className="mt-6 flex justify-center">
						<button
							type="button"
							data-testid="walt-unlock-train"
							onClick={onUnlockTrain}
							className="cursor-pointer rounded border border-barn-red/60 bg-barn-red/30 px-6 py-2 text-xs font-bold uppercase tracking-wider text-barn-red transition hover:bg-barn-red/50"
						>
							Claim Your Train & Unlock Multiplayer
						</button>
					</div>
				</div>
			</div>
		);
	}

	return null;
}
