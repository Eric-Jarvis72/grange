import { describe, expect, it } from "vitest";
import { isPolite } from "./voicePeers";

describe("isPolite", () => {
	it("picks exactly one polite side for a pair", () => {
		expect(isPolite("aaa", "bbb")).toBe(true);
		expect(isPolite("bbb", "aaa")).toBe(false);
	});

	it("is stable for equal ids", () => {
		expect(isPolite("same", "same")).toBe(false);
	});
});
