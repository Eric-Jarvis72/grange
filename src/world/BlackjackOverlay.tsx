import { useCallback, useEffect, useRef, useState } from "react";
import type { BlackjackSnapshot } from "../../shared/casino";
import { MIN_BET } from "./blackjack";
import { BlackjackSeat, totalLabel } from "./blackjackSeat";
import { buildDealerSlots, cardCode } from "./cardSlots";
import { Deck } from "./Deck";
import { PlayingCard } from "./PlayingCard";
import {
	emitTableAction,
	joinTable,
	leaveTable,
	subscribeTable,
} from "./tableClient";
import "./blackjack.css";

const CHIPS = [5, 25, 100];

interface BlackjackOverlayProps {
	onClose: () => void;
}

export function BlackjackOverlay({ onClose }: BlackjackOverlayProps) {
	const [snapshot, setSnapshot] = useState<BlackjackSnapshot | null>(null);
	const [betInput, setBetInput] = useState(String(MIN_BET));
	const [error, setError] = useState<string | null>(null);

	const deckRef = useRef<HTMLDivElement>(null);
	const seen = useRef<Set<string>>(new Set());

	useEffect(() => {
		joinTable("blackjack", (res) => {
			if (!res.ok) setError(res.error ?? "Could not join the table");
		});
		const unsubscribe = subscribeTable((value) => {
			if (value && value.game === "blackjack") setSnapshot(value);
		});
		return () => {
			unsubscribe();
			leaveTable();
		};
	}, []);

	const codes = snapshot
		? [
				...snapshot.dealer.map(cardCode),
				...snapshot.seats.flatMap((seat) =>
					seat.hands.flatMap((hand) => hand.cards.map(cardCode)),
				),
			]
		: [];
	const isNew = (code: string) => !seen.current.has(code);
	useEffect(() => {
		seen.current = new Set(codes);
	});

	useEffect(() => {
		const onKey = (event: KeyboardEvent) => {
			if (event.key === "Escape") onClose();
		};
		window.addEventListener("keydown", onKey);
		return () => window.removeEventListener("keydown", onKey);
	}, [onClose]);

	const act = useCallback((action: string, extra?: Record<string, unknown>) => {
		emitTableAction(action, extra, (res) =>
			setError(res.ok ? null : (res.error ?? "Action failed")),
		);
	}, []);

	const chooseBet = (amount: number) => {
		setBetInput(String(amount));
		act("bet", { amount });
	};

	const deal = () => {
		const amount = Math.max(MIN_BET, Math.floor(Number(betInput) || 0));
		act("bet", { amount });
		act("deal");
	};

	if (!snapshot) {
		return (
			<div className="bj-overlay" data-testid="blackjack-overlay">
				<div className="bj-panel" role="dialog" aria-label="Blackjack table">
					<header className="bj-header">
						<h2 className="bj-title">Blackjack</h2>
						<button
							type="button"
							className="bj-close"
							data-testid="blackjack-close"
							onClick={onClose}
						>
							Leave
						</button>
					</header>
					<p className="bj-message">{error ?? "Joining the tableâ€¦"}</p>
				</div>
			</div>
		);
	}

	const betting = snapshot.phase === "betting";
	const slots = buildDealerSlots(snapshot.dealer, snapshot.dealerHidden);

	return (
		<div className="bj-overlay" data-testid="blackjack-overlay">
			<div className="bj-panel" role="dialog" aria-label="Blackjack table">
				<header className="bj-header">
					<h2 className="bj-title">Blackjack</h2>
					<span className="bj-balance" data-testid="blackjack-balance">
						${snapshot.balance.toLocaleString()}
					</span>
					<Deck deckRef={deckRef} />
					<button
						type="button"
						className="bj-close"
						data-testid="blackjack-close"
						onClick={onClose}
					>
						Leave
					</button>
				</header>

				<div className="bj-scroll">
					<section className="bj-seat bj-dealer" data-testid="blackjack-dealer">
						<span className="bj-seat-name">Dealer</span>
						<div className="bj-hand">
							{slots.map((slot, i) => (
								<PlayingCard
									key={slot.key}
									card={slot.card}
									faceDown={slot.faceDown}
									deal={isNew(slot.code)}
									dealDelay={i * 90}
									deckRef={deckRef}
								/>
							))}
						</div>
						<span className="bj-total">
							{snapshot.dealerHidden
								? `${snapshot.dealerTotal} + ?`
								: totalLabel(snapshot.dealerTotal, snapshot.dealerSoft)}
						</span>
					</section>

					<section className="bj-players">
						{snapshot.seats.map((seat) => (
							<BlackjackSeat
								key={seat.name}
								seat={seat}
								isNew={isNew}
								deckRef={deckRef}
							/>
						))}
					</section>
				</div>

				<p className="bj-message" data-testid="blackjack-message">
					{error ?? snapshot.message}
				</p>

				{betting && snapshot.canBet && (
					<div className="bj-betting">
						<div className="bj-chips">
							{CHIPS.map((chip) => (
								<button
									key={chip}
									type="button"
									className="bj-chip"
									data-testid={`blackjack-chip-${chip}`}
									disabled={chip > snapshot.balance}
									onClick={() => chooseBet(chip)}
								>
									${chip}
								</button>
							))}
							<button
								type="button"
								className="bj-chip"
								data-testid="blackjack-chip-all"
								disabled={snapshot.balance < MIN_BET}
								onClick={() => chooseBet(snapshot.balance)}
							>
								All-in
							</button>
						</div>
						<label className="bj-bet-field">
							Bet
							<input
								type="number"
								min={MIN_BET}
								value={betInput}
								data-testid="blackjack-bet-input"
								onChange={(event) => setBetInput(event.target.value)}
							/>
						</label>
						<button
							type="button"
							className="bj-action bj-primary"
							data-testid="blackjack-deal"
							disabled={snapshot.balance < MIN_BET}
							onClick={deal}
						>
							Deal
						</button>
					</div>
				)}

				{(snapshot.canHit ||
					snapshot.canStand ||
					snapshot.canDouble ||
					snapshot.canSplit ||
					snapshot.canSurrender) && (
					<div className="bj-actions">
						<button
							type="button"
							className="bj-action"
							data-testid="blackjack-hit"
							disabled={!snapshot.canHit}
							onClick={() => act("hit")}
						>
							Hit
						</button>
						<button
							type="button"
							className="bj-action"
							data-testid="blackjack-stand"
							disabled={!snapshot.canStand}
							onClick={() => act("stand")}
						>
							Stand
						</button>
						<button
							type="button"
							className="bj-action"
							data-testid="blackjack-double"
							disabled={!snapshot.canDouble}
							onClick={() => act("double")}
						>
							Double
						</button>
						<button
							type="button"
							className="bj-action"
							data-testid="blackjack-split"
							disabled={!snapshot.canSplit}
							onClick={() => act("split")}
						>
							Split
						</button>
						<button
							type="button"
							className="bj-action"
							data-testid="blackjack-forfeit"
							disabled={!snapshot.canSurrender}
							onClick={() => act("surrender")}
						>
							Forfeit
						</button>
					</div>
				)}

				{snapshot.canNextHand && (
					<div className="bj-actions">
						<button
							type="button"
							className="bj-action bj-primary"
							data-testid="blackjack-play-again"
							onClick={() => act("nextHand")}
						>
							Play again
						</button>
						<button
							type="button"
							className="bj-action"
							data-testid="blackjack-leave"
							onClick={onClose}
						>
							Leave table
						</button>
					</div>
				)}
			</div>
		</div>
	);
}
