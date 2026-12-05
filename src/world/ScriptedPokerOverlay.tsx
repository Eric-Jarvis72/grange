import { useEffect, useRef, useState } from "react";
import { cardCode } from "./cardSlots";
import { Deck } from "./Deck";
import { economy } from "./EconomyManager";
import { PlayingCard } from "./PlayingCard";
import { ScriptedPokerGame } from "./scriptedPokerGame";
import "./blackjack.css";
import "./poker.css";

interface ScriptedPokerOverlayProps {
	onClose: () => void;
	onWin: () => void;
}

const EMPTY_SLOTS = ["slot-0", "slot-1", "slot-2", "slot-3", "slot-4"];

export function ScriptedPokerOverlay({
	onClose,
	onWin,
}: ScriptedPokerOverlayProps) {
	const [game] = useState(() => new ScriptedPokerGame(onWin));
	const [snapshot, setSnapshot] = useState(() => game.snapshot());
	const deckRef = useRef<HTMLDivElement>(null);
	const balance = economy.getBalance();

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape" && snapshot.canLeave) onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [snapshot.canLeave, onClose]);

	const update = () => setSnapshot(game.snapshot());

	return (
		<div className="bj-overlay" data-testid="scripted-poker-overlay">
			<div
				className="bj-panel poker-panel max-w-2xl"
				role="dialog"
				aria-label="Storyline Poker Table"
			>
				<header className="bj-header">
					<h2 className="bj-title">Barnaby's Poker Table</h2>
					<span className="pk-pot" data-testid="scripted-poker-pot">
						Pot ${snapshot.pot}
					</span>
					{snapshot.trainWagered && (
						<span
							className="rounded bg-amber-600/30 px-2 py-0.5 text-xs font-bold text-amber-300"
							data-testid="train-wager-badge"
						>
							🚂 Steam Train Wagered!
						</span>
					)}
					<span className="bj-balance">${balance.toLocaleString()}</span>
					<Deck deckRef={deckRef} testId="scripted-poker-deck" />
					{snapshot.canLeave && (
						<button
							type="button"
							className="bj-close"
							data-testid="scripted-poker-close"
							onClick={onClose}
						>
							Leave
						</button>
					)}
				</header>

				<div className="p-3 bg-stone-900/80 border-b border-stone-800 flex flex-col gap-2">
					<div className="flex items-start gap-2">
						<div
							className="w-5 h-5 bg-blue-500 rounded shrink-0 mt-0.5"
							title="Barnaby"
						/>
						<div>
							<span className="text-xs font-bold text-blue-400">Barnaby:</span>
							<p className="text-xs text-cream italic">
								"{snapshot.barnabySpeech}"
							</p>
						</div>
					</div>
					<div className="flex items-start gap-2">
						<div
							className="w-5 h-5 bg-emerald-500 rounded shrink-0 mt-0.5"
							title="Felix"
						/>
						<div>
							<span className="text-xs font-bold text-emerald-400">Felix:</span>
							<p className="text-xs text-emerald-200 italic">
								"{snapshot.felixSpeech}"
							</p>
						</div>
					</div>
				</div>

				<div className="bj-scroll">
					<section className="bj-seat" data-testid="scripted-dealer">
						<span className="bj-seat-name">Barnaby</span>
						<div className="bj-hand">
							{snapshot.dealerHole.map((card, index) => (
								<PlayingCard
									key={
										snapshot.dealerHidden ? `hidden-${index}` : cardCode(card)
									}
									card={snapshot.dealerHidden ? undefined : card}
									faceDown={snapshot.dealerHidden}
									deal={true}
									deckRef={deckRef}
								/>
							))}
							{snapshot.dealerHole.length === 0 && (
								<p className="bj-empty">Waiting for deal...</p>
							)}
						</div>
					</section>

					<div className="poker-community">
						{snapshot.community.map((card) => (
							<PlayingCard
								key={cardCode(card)}
								card={card}
								deal={true}
								deckRef={deckRef}
							/>
						))}
						{EMPTY_SLOTS.slice(snapshot.community.length).map((key) => (
							<div className="poker-slot" key={key} aria-hidden="true" />
						))}
					</div>

					<section
						className="bj-seat poker-player"
						data-testid="scripted-player"
					>
						<span className="bj-seat-name">You</span>
						<div className="bj-hand">
							{snapshot.playerHole.map((card) => (
								<PlayingCard
									key={cardCode(card)}
									card={card}
									deal={true}
									deckRef={deckRef}
								/>
							))}
							{snapshot.playerHole.length === 0 && (
								<p className="bj-empty">Waiting for deal...</p>
							)}
						</div>
						{snapshot.phase !== "ready" && (
							<span className="bj-total">
								Hand:{" "}
								{snapshot.phase === "river"
									? "Broadway Straight (A-K-Q-J-10)"
									: "Ace-King of Spades"}
							</span>
						)}
					</section>
				</div>

				<div className="bj-actions">
					{snapshot.canDeal && (
						<button
							type="button"
							className="bj-action bj-primary"
							data-testid="scripted-deal"
							onClick={() => {
								game.deal();
								update();
							}}
						>
							Deal Hand (25 GC)
						</button>
					)}
					{snapshot.canCall && (
						<button
							type="button"
							className="bj-action bj-primary"
							data-testid="scripted-call"
							onClick={() => {
								game.call();
								update();
							}}
						>
							{snapshot.phase === "turn"
								? "Match Bet & Wager (25 GC)"
								: "Call (25 GC)"}
						</button>
					)}
					{snapshot.canFold && (
						<button
							type="button"
							className="bj-action"
							data-testid="scripted-fold"
							onClick={() => {
								game.fold();
								update();
							}}
						>
							Fold
						</button>
					)}
					{snapshot.canClaim && (
						<button
							type="button"
							className="bj-action bj-primary"
							data-testid="scripted-claim"
							onClick={() => {
								game.claim();
								update();
							}}
						>
							Claim Pot & Steam Train!
						</button>
					)}
					{snapshot.canLeave && (
						<button
							type="button"
							className="bj-action"
							data-testid="scripted-leave"
							onClick={onClose}
						>
							Leave Table
						</button>
					)}
				</div>
			</div>
		</div>
	);
}
