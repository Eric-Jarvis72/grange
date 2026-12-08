import type { Card } from "./blackjack";
import { economy } from "./EconomyManager";

export type ScriptedPokerPhase =
	| "ready"
	| "preflop"
	| "flop"
	| "turn"
	| "river"
	| "won";

export interface ScriptedPokerSnapshot {
	phase: ScriptedPokerPhase;
	pot: number;
	trainWagered: boolean;
	playerHole: Card[];
	dealerHole: Card[];
	dealerHidden: boolean;
	community: Card[];
	barnabySpeech: string;
	felixSpeech: string;
	warning?: string;
	canDeal: boolean;
	canCall: boolean;
	canFold: boolean;
	canClaim: boolean;
	canLeave: boolean;
}

const PLAYER_CARDS: Card[] = [
	{ rank: "A", suit: "spades" },
	{ rank: "K", suit: "spades" },
];

const BARNABY_CARDS: Card[] = [
	{ rank: "Q", suit: "spades" },
	{ rank: "Q", suit: "diamonds" },
];

const FLOP_CARDS: Card[] = [
	{ rank: "Q", suit: "clubs" },
	{ rank: "J", suit: "spades" },
	{ rank: "10", suit: "spades" },
];

const TURN_CARD: Card = { rank: "4", suit: "spades" };
const RIVER_CARD: Card = { rank: "2", suit: "hearts" };

export class ScriptedPokerGame {
	private phase: ScriptedPokerPhase = "ready";
	private pot = 0;
	private trainWagered = false;
	private dealerHidden = true;
	private community: Card[] = [];
	private barnabySpeech =
		"Well look who walked in! You think you've got the grit to sit at Barnaby's table? 25 coins to see the cards, kid!";
	private felixSpeech =
		"Watch yourself, stranger. Barnaby's on a heater, but his head's bigger than his stack.";
	private warning = "";

	constructor(private readonly onWin?: () => void) {}

	private ensureChips(amount: number): void {
		const current = economy.getBalance();
		if (current < amount) {
			economy.depositChips(amount - current);
		}
	}

	deal(): boolean {
		if (this.phase !== "ready") return false;
		this.ensureChips(25);
		economy.withdrawChips(25);
		this.pot = 50;
		this.phase = "preflop";
		this.barnabySpeech =
			"Not bad, not bad. But I've seen rocks with better poker faces. You want to see the flop or run home?";
		this.felixSpeech =
			"Ace-King of spades... that's a mighty fine start. See what the board brings.";
		this.warning = "";
		return true;
	}

	call(): boolean {
		if (this.phase === "preflop") {
			this.community = [...FLOP_CARDS];
			this.pot += 25; // Barnaby's flop bet
			this.phase = "flop";
			this.barnabySpeech =
				"Aha! Now THAT is a flop! Queen in the window! 25 coins to see the turn, farmer!";
			this.felixSpeech =
				"You've got the nut straight! He thinks he has you beat with that Queen. Call him!";
			this.warning = "";
			return true;
		}

		if (this.phase === "flop") {
			this.ensureChips(25);
			economy.withdrawChips(25);
			this.community = [...FLOP_CARDS, TURN_CARD];
			this.pot += 50; // Player matches 25 + Barnaby's turn bet 25
			this.trainWagered = true;
			this.phase = "turn";
			this.barnabySpeech =
				"I'm feeling invincible! I'm going ALL-IN! Another 25 coins AND the deed to my steam train! Match me if you dare!";
			this.felixSpeech =
				"A steam train?! Barnaby's completely lost his mind! Match his bet and take that train!";
			this.warning = "";
			return true;
		}

		if (this.phase === "turn") {
			this.ensureChips(25);
			economy.withdrawChips(25);
			this.community = [...FLOP_CARDS, TURN_CARD, RIVER_CARD];
			this.pot += 25; // Player matches 25
			this.dealerHidden = false;
			this.phase = "river";
			this.barnabySpeech =
				"Read 'em and weep! Three Queens! The train stays with—wait, WHAT?!";
			this.felixSpeech =
				"Broadway straight! Ace to Ten! Barnaby, your three queens are beat!";
			this.warning = "";
			return true;
		}

		return false;
	}

	fold(): boolean {
		if (this.phase === "preflop") {
			this.warning =
				"Whoa there, partner! You're holding Ace-King suited! That's a powerhouse—call him!";
			this.felixSpeech = this.warning;
			return false;
		}
		if (this.phase === "flop") {
			this.warning =
				"Hold your horses! You just flopped the nut straight, with a royal flush draw! Don't fold!";
			this.felixSpeech = this.warning;
			return false;
		}
		if (this.phase === "turn") {
			this.warning =
				"ARE YOU OUT OF YOUR MIND?! He just wagered his entire steam train against an unbeatable hand! Call him immediately!";
			this.felixSpeech = this.warning;
			return false;
		}
		return false;
	}

	claim(): boolean {
		if (this.phase !== "river") return false;
		economy.depositChips(this.pot);
		this.phase = "won";
		this.barnabySpeech =
			"GAAAH! My train! My glorious locomotive! Gone to a dirt farmer! I CAN'T TAKE THIS ANYMORE!";
		this.felixSpeech =
			"You actually did it! You won Barnaby's steam train! Head outside and talk to Walt—he'll know what to do.";
		this.warning = "";
		this.onWin?.();
		return true;
	}

	snapshot(): ScriptedPokerSnapshot {
		return {
			phase: this.phase,
			pot: this.pot,
			trainWagered: this.trainWagered,
			playerHole: this.phase === "ready" ? [] : PLAYER_CARDS,
			dealerHole: this.phase === "ready" ? [] : BARNABY_CARDS,
			dealerHidden: this.dealerHidden,
			community: [...this.community],
			barnabySpeech: this.barnabySpeech,
			felixSpeech: this.felixSpeech,
			warning: this.warning,
			canDeal: this.phase === "ready",
			canCall:
				this.phase === "preflop" ||
				this.phase === "flop" ||
				this.phase === "turn",
			canFold:
				this.phase === "preflop" ||
				this.phase === "flop" ||
				this.phase === "turn",
			canClaim: this.phase === "river",
			canLeave: this.phase === "ready" || this.phase === "won",
		};
	}
}
