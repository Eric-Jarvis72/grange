import { useCallback, useEffect, useRef, useState } from "react";
import type { PokerSnapshot } from "../../shared/casino";
import { cardCode } from "./cardSlots";
import { Deck } from "./Deck";
import { PlayingCard } from "./PlayingCard";
import { PokerSeat } from "./pokerSeat";
import {
	emitTableAction,
	joinTable,
	leaveTable,
	subscribeTable,
} from "./tableClient";
import "./blackjack.css";
import "./poker.css";

const EMPTY_SLOTS = ["slot-0", "slot-1", "slot-2", "slot-3", "slot-4"];

interface PokerOverlayProps {
	onClose: () => void;
}

export function PokerOverlay({ onClose }: PokerOverlayProps) {
	const [snapshot, setSnapshot] = useState<PokerSnapshot | null>(null);
	const [raiseTo, setRaiseTo] = useState(0);
	const [error, setError] = useState<string | null>(null);

	const deckRef = useRef<HTMLDivElement>(null);
	const seen = useRef<Set<string>>(new Set());

	useEffect(() => {
		joinTable("poker", (res) => {
			if (!res.ok) setError(res.error ?? "Could not join the table");
		});
		const unsubscribe = subscribeTable((value) => {
			if (value && value.game === "poker") setSnapshot(value);
		});
		return () => {
			unsubscribe();
			leaveTable();
		};
	}, []);

	const codes = snapshot
		? [
				...snapshot.community.map(cardCode),
				...snapshot.seats.flatMap((seat) =>
					(seat.hole ?? []).map(cardCode),
				),
			]
		: [];
	const isNew = (code: string) => !seen.current.has(code);
	useEffect(() => {
		seen.current = new Set(codes);
	});

	useEffect(() => {
		if (snapshot?.canCheck || snapshot?.canCall) setRaiseTo(snapshot.minRaiseTo);
	}, [snapshot?.canCheck, snapshot?.canCall, snapshot?.minRaiseTo]);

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

	const clampRaise = (value: number) =>
		Math.min(snapshot?.maxRaiseTo ?? 0, Math.max(snapshot?.minRaiseTo ?? 0, Math.floor(value)));

	if (!snapshot) {
		return (
			<div className="bj-overlay" data-testid="poker-overlay">
				<div className="bj-panel poker-panel" role="dialog" aria-label="Poker table">
					<header className="bj-header">
						<h2 className="bj-title">Texas Hold'em</h2>
						<button
							type="button"
							className="bj-close"
							data-testid="poker-close"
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

	const betting = snapshot.canCheck || snapshot.canCall || snapshot.canRaise || snapshot.canFold;

	return (
		<div className="bj-overlay" data-testid="poker-overlay">
			<div className="bj-panel poker-panel" role="dialog" aria-label="Poker table">
				<header className="bj-header">
					<h2 className="bj-title">Texas Hold'em</h2>
					<span className="pk-pot" data-testid="poker-pot">
						Pot ${snapshot.pot}
					</span>
					<span className="bj-balance" data-testid="poker-balance">
						${snapshot.balance.toLocaleString()}
					</span>
					<Deck deckRef={deckRef} testId="poker-deck" />
					<button
						type="button"
						className="bj-close"
						data-testid="poker-close"
						onClick={onClose}
					>
						Leave
					</button>
				</header>

				<div className="bj-scroll">
					<section className="bj-seats" data-testid="poker-seats">
						{snapshot.seats.map((seat) => (
							<PokerSeat
								key={seat.name}
								seat={seat}
								isNew={isNew}
								deckRef={deckRef}
							/>
						))}
					</section>

					<div className="poker-community" data-testid="poker-community">
						{snapshot.community.map((card, i) => (
							<PlayingCard
								key={cardCode(card)}
								card={card}
								deal={isNew(cardCode(card))}
								dealDelay={i * 80}
								deckRef={deckRef}
							/>
						))}
						{EMPTY_SLOTS.slice(snapshot.community.length).map((key) => (
							<div className="poker-slot" key={key} aria-hidden="true" />
						))}
					</div>
				</div>

				<p className="bj-message" data-testid="poker-message">
					{error ?? snapshot.message}
				</p>

				{snapshot.canStart && (
					<div className="bj-actions">
						<button
							type="button"
							className="bj-action bj-primary"
							data-testid="poker-deal"
							onClick={() => act("start")}
						>
							{snapshot.phase === "showdown" ? "Next hand" : "Deal"}
						</button>
						<button
							type="button"
							className="bj-action"
							data-testid="poker-leave"
							onClick={onClose}
						>
							Leave table
						</button>
					</div>
				)}

				{betting && (
					<>
						<div className="bj-actions">
							<button
								type="button"
								className="bj-action"
								data-testid="poker-fold"
								disabled={!snapshot.canFold}
								onClick={() => act("fold")}
							>
								Fold
							</button>
							{snapshot.canCheck ? (
								<button
									type="button"
									className="bj-action bj-primary"
									data-testid="poker-check"
									onClick={() => act("check")}
								>
									Check
								</button>
							) : (
								<button
									type="button"
									className="bj-action bj-primary"
									data-testid="poker-call"
									disabled={!snapshot.canCall}
									onClick={() => act("call")}
								>
									Call ${snapshot.callAmount}
								</button>
							)}
						</div>
						{snapshot.canRaise && (
							<div className="bj-betting">
								<div className="bj-chips">
									<button
										type="button"
										className="bj-chip"
										onClick={() => setRaiseTo(snapshot.minRaiseTo)}
									>
										Min
									</button>
									<button
										type="button"
										className="bj-chip"
										onClick={() =>
											setRaiseTo(clampRaise(snapshot.currentBet + snapshot.pot * 0.5))
										}
									>
										Â½ Pot
									</button>
									<button
										type="button"
										className="bj-chip"
										onClick={() => setRaiseTo(clampRaise(snapshot.currentBet + snapshot.pot))}
									>
										Pot
									</button>
									<button
										type="button"
										className="bj-chip"
										data-testid="poker-all-in"
										onClick={() => setRaiseTo(snapshot.maxRaiseTo)}
									>
										All in
									</button>
								</div>
								<label className="bj-bet-field">
									Raise
									<input
										type="number"
										min={snapshot.minRaiseTo}
										max={snapshot.maxRaiseTo}
										value={raiseTo}
										data-testid="poker-raise-input"
										onChange={(event) => setRaiseTo(Number(event.target.value))}
									/>
								</label>
								<button
									type="button"
									className="bj-action bj-primary"
									data-testid="poker-raise"
									onClick={() => act("raise", { to: clampRaise(raiseTo) })}
								>
									Raise to ${clampRaise(raiseTo)}
								</button>
							</div>
						)}
					</>
				)}
			</div>
		</div>
	);
}
