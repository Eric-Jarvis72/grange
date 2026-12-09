import type { RefObject } from "react";
import type { BlackjackSeatView } from "../../shared/casino";
import { cardCode } from "./cardSlots";
import { PlayingCard } from "./PlayingCard";

const RESULT_LABEL: Record<string, string> = {
	blackjack: "Blackjack",
	win: "Win",
	push: "Push",
	lose: "Lose",
	bust: "Bust",
	surrender: "Surrender",
};

export function totalLabel(total: number, soft: boolean): string {
	if (total > 21) return `${total} (bust)`;
	if (soft && total !== 21) return `${total} (soft)`;
	return String(total);
}

interface BlackjackSeatProps {
	seat: BlackjackSeatView;
	isNew: (code: string) => boolean;
	deckRef: RefObject<HTMLDivElement>;
}

/** One player's seat: their hand(s), totals, wagers, and result. */
export function BlackjackSeat({ seat, isNew, deckRef }: BlackjackSeatProps) {
	const label =
		seat.you && seat.hands.length <= 1
			? "You"
			: seat.hands.length > 1
				? `${seat.name} · Hand`
				: seat.name;

	return (
		<div
			className={
				seat.active ? "bj-seat bj-player bj-player-active" : "bj-seat bj-player"
			}
			data-testid="blackjack-player-hand"
		>
			<span className="bj-seat-name">
				{label}
				{seat.waiting ? " (waiting)" : ""}
			</span>
			{seat.hands.map((hand) => (
				<div
					className="bj-subhand"
					key={hand.cards[0] ? cardCode(hand.cards[0]) : seat.name}
				>
					<div className="bj-hand">
						{hand.cards.map((card, i) => (
							<PlayingCard
								key={cardCode(card)}
								card={card}
								deal={isNew(cardCode(card))}
								dealDelay={i * 90}
								deckRef={deckRef}
							/>
						))}
					</div>
					<span className="bj-total">
						{totalLabel(hand.total, hand.soft)} · ${hand.wager}
					</span>
					{hand.result && (
						<span className="bj-result">{RESULT_LABEL[hand.result]}</span>
					)}
				</div>
			))}
			{seat.hands.length === 0 && !seat.waiting && (
				<span className="bj-total">Bet ${seat.bet}</span>
			)}
		</div>
	);
}
