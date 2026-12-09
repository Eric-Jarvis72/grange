import type { RefObject } from "react";
import type { HandCategory, PokerSeatView } from "../../shared/casino";
import { cardCode } from "./cardSlots";
import { PlayingCard } from "./PlayingCard";
import { CATEGORY_LABEL } from "./pokerHand";

const HIDDEN_HOLE = ["hole-0", "hole-1"];

export function bestLabel(category: HandCategory | null): string {
	return category ? CATEGORY_LABEL[category] : "—";
}

interface PokerSeatProps {
	seat: PokerSeatView;
	isNew: (code: string) => boolean;
	deckRef: RefObject<HTMLDivElement>;
}

/** One player's seat. Other seats' hole cards arrive null and render face-down. */
export function PokerSeat({ seat, isNew, deckRef }: PokerSeatProps) {
	return (
		<section
			className={
				seat.you ? "bj-seat poker-player" : "bj-seat poker-player poker-opponent"
			}
			data-testid={seat.you ? "poker-player" : `poker-opponent-${seat.name}`}
		>
			<span className="bj-seat-name">
				{seat.you ? "You" : seat.name}
				{seat.folded ? " (folded)" : ""}
				{seat.turn ? " · to act" : ""}
			</span>
			<div
				className="bj-hand"
				{...(seat.you ? { "data-testid": "poker-player-hand" } : {})}
			>
				{seat.hole
					? seat.hole.map((card) => (
							<PlayingCard
								key={cardCode(card)}
								card={card}
								deal={isNew(cardCode(card))}
								deckRef={deckRef}
							/>
						))
					: HIDDEN_HOLE.map((key) => (
							<PlayingCard key={key} faceDown deckRef={deckRef} />
						))}
			</div>
			<span className="bj-total">
				{seat.hole ? `Best: ${bestLabel(seat.best)} · ` : ""}${seat.total} in
				{seat.committed > 0 ? ` · $${seat.committed} this street` : ""}
			</span>
		</section>
	);
}
