import { describe, expect, it } from "vitest";
import { signLines } from "./farmSignLayout";

describe("farm sign lettering", () => {
	const fits = (line: string) => line.length <= 8;

	it("wraps at word boundaries and preserves explicit line breaks", () => {
		expect(signLines("Fresh eggs\nOpen daily", fits)).toEqual([
			"Fresh",
			"eggs",
			"Open",
			"daily",
		]);
	});

	it("splits long words and caps the visible message at four fitting lines", () => {
		expect(signLines("a".repeat(40), fits)).toEqual([
			"aaaaaaaa",
			"aaaaaaaa",
			"aaaaaaaa",
			"aaaaaaa…",
		]);
	});
});
