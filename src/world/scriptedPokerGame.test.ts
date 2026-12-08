import { beforeEach, describe, expect, it, vi } from "vitest";
import { economy } from "./EconomyManager";
import { ScriptedPokerGame } from "./scriptedPokerGame";

describe("ScriptedPokerGame", () => {
	beforeEach(() => {
		economy.setBalance(100);
	});

	it("prevents folding on preflop, flop, and turn with Felix warnings", () => {
		const game = new ScriptedPokerGame();
		expect(game.deal()).toBe(true);

		let snap = game.snapshot();
		expect(snap.phase).toBe("preflop");
		expect(snap.canFold).toBe(true);

		// Try folding on preflop
		expect(game.fold()).toBe(false);
		snap = game.snapshot();
		expect(snap.phase).toBe("preflop");
		expect(snap.felixSpeech).toContain("Ace-King suited");

		// Call to flop
		expect(game.call()).toBe(true);
		snap = game.snapshot();
		expect(snap.phase).toBe("flop");

		// Try folding on flop
		expect(game.fold()).toBe(false);
		snap = game.snapshot();
		expect(snap.phase).toBe("flop");
		expect(snap.felixSpeech).toContain("flopped the nut straight");

		// Call to turn
		expect(game.call()).toBe(true);
		snap = game.snapshot();
		expect(snap.phase).toBe("turn");
		expect(snap.trainWagered).toBe(true);

		// Try folding on turn
		expect(game.fold()).toBe(false);
		snap = game.snapshot();
		expect(snap.phase).toBe("turn");
		expect(snap.felixSpeech).toContain("wagered his entire steam train");
	});

	it("progresses to showdown and claims train & pot", () => {
		const onWin = vi.fn();
		const game = new ScriptedPokerGame(onWin);

		game.deal();
		game.call(); // flop
		game.call(); // turn
		game.call(); // river

		let snap = game.snapshot();
		expect(snap.phase).toBe("river");
		expect(snap.dealerHidden).toBe(false);
		expect(snap.canClaim).toBe(true);
		expect(snap.canCall).toBe(false);

		expect(game.claim()).toBe(true);
		snap = game.snapshot();
		expect(snap.phase).toBe("won");
		expect(snap.canLeave).toBe(true);
		expect(onWin).toHaveBeenCalledTimes(1);
	});
});
