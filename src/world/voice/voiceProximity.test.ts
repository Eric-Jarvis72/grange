import { describe, expect, it } from "vitest";
import {
	proximityGain,
	VOICE_FAR_DISTANCE,
	VOICE_NEAR_DISTANCE,
} from "./voiceProximity";

describe("proximityGain", () => {
	it("is full volume inside the near radius", () => {
		expect(proximityGain(0)).toBe(1);
		expect(proximityGain(VOICE_NEAR_DISTANCE)).toBe(1);
	});

	it("is silent at and beyond the far radius", () => {
		expect(proximityGain(VOICE_FAR_DISTANCE)).toBe(0);
		expect(proximityGain(VOICE_FAR_DISTANCE + 100)).toBe(0);
	});

	it("falls off linearly between the two radii", () => {
		const middle = (VOICE_NEAR_DISTANCE + VOICE_FAR_DISTANCE) / 2;
		expect(proximityGain(middle)).toBeCloseTo(0.5, 5);
	});

	it("treats a missing distance as audible", () => {
		expect(proximityGain(Number.NaN)).toBe(1);
		expect(proximityGain(Number.POSITIVE_INFINITY)).toBe(1);
	});
});
