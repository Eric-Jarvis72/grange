/**
 * Wire contracts for the server-authoritative casino tables.
 *
 * The casino is the one place where the server, not the SPA, owns the game
 * state: decks, seats, and wallet settlement live in Elixir (`Grange.Casino`)
 * and the client only renders the snapshots pushed over `table:*`. These types
 * mirror the Elixir views exactly, the same way `shared/crops.ts` mirrors
 * `Grange.Crops`.
 */

export type CardSuit = "hearts" | "diamonds" | "clubs" | "spades";

export type CardRank =
	| "A"
	| "2"
	| "3"
	| "4"
	| "5"
	| "6"
	| "7"
	| "8"
	| "9"
	| "10"
	| "J"
	| "Q"
	| "K";

export interface CasinoCard {
	rank: CardRank;
	suit: CardSuit;
}

/** The two seat-based tables in the casino. */
export type CasinoGame = "blackjack" | "poker";

export type HandCategory =
	| "highCard"
	| "pair"
	| "twoPair"
	| "trips"
	| "straight"
	| "flush"
	| "fullHouse"
	| "quads"
	| "straightFlush";

/* ------------------------------------------------------------------ */
/* Blackjack                                                          */
/* ------------------------------------------------------------------ */

export type BlackjackPhase = "betting" | "play" | "dealer" | "settled";

export type BlackjackResult =
	| "blackjack"
	| "win"
	| "push"
	| "lose"
	| "bust"
	| "surrender";

export interface BlackjackHandView {
	cards: CasinoCard[];
	total: number;
	soft: boolean;
	wager: number;
	result: BlackjackResult | null;
}

export interface BlackjackSeatView {
	name: string;
	/** Wager locked for the current round, 0 while deciding. */
	bet: number;
	/** True once the seat has confirmed its bet and will be dealt in. */
	ready: boolean;
	/** True for a seat that joined mid-hand and sits this round out. */
	waiting: boolean;
	/** True while it is this seat's turn to act. */
	active: boolean;
	/** True for the viewer's own seat. */
	you: boolean;
	hands: BlackjackHandView[];
}

export interface BlackjackSnapshot {
	game: "blackjack";
	phase: BlackjackPhase;
	dealer: CasinoCard[];
	/** True while the dealer's hole card is face-down. */
	dealerHidden: boolean;
	dealerTotal: number;
	dealerSoft: boolean;
	seats: BlackjackSeatView[];
	message: string;
	minBet: number;
	/** This viewer's own wallet balance, re-synced after each settlement. */
	balance: number;
	canBet: boolean;
	canDeal: boolean;
	canNextHand: boolean;
	canHit: boolean;
	canStand: boolean;
	canDouble: boolean;
	canSplit: boolean;
	canSurrender: boolean;
}

/* ------------------------------------------------------------------ */
/* Poker                                                              */
/* ------------------------------------------------------------------ */

export type PokerPhase = "waiting" | "betting" | "showdown";

export type PokerStreet = "preflop" | "flop" | "turn" | "river";

export interface PokerSeatView {
	name: string;
	/** Chips put in on the current street. */
	committed: number;
	/** Chips put in across the whole hand. */
	total: number;
	folded: boolean;
	allIn: boolean;
	you: boolean;
	/** True while it is this seat's turn to act. */
	turn: boolean;
	/** The seat's two hole cards, or null when hidden from this viewer. */
	hole: CasinoCard[] | null;
	best: HandCategory | null;
}

export interface PokerSnapshot {
	game: "poker";
	phase: PokerPhase;
	street: PokerStreet;
	community: CasinoCard[];
	seats: PokerSeatView[];
	pot: number;
	currentBet: number;
	callAmount: number;
	minRaiseTo: number;
	maxRaiseTo: number;
	/** Minimum seated players before a hand can start. */
	minPlayers: number;
	message: string;
	winners: string[];
	balance: number;
	canStart: boolean;
	canCheck: boolean;
	canCall: boolean;
	canRaise: boolean;
	canFold: boolean;
}

export type TableSnapshot = BlackjackSnapshot | PokerSnapshot;
