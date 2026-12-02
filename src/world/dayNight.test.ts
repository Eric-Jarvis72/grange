import { describe, expect, it } from "vitest";
import {
	cycleTimeNow,
	DAY_NIGHT_CYCLE_MS,
	DAY_PHASE_MS,
	dayPhaseFor,
	dayPhaseNow,
	formatClockCountdown,
	NIGHT_PHASE_MS,
	normalizeCycleTime,
	type WorldTime,
	worldClockReading,
} from "../../shared/mechanics";

function timeAt(cycleTime: number): WorldTime {
	return {
		cycle_time_ms: cycleTime,
		cycle_length_ms: DAY_NIGHT_CYCLE_MS,
		day_length_ms: DAY_PHASE_MS,
		night_length_ms: NIGHT_PHASE_MS,
		phase: dayPhaseFor(cycleTime),
		server_time_ms: 0,
	};
}

describe("day/night mechanics", () => {
	it("has a 36 minute cycle with 24 minutes of day", () => {
		expect(DAY_NIGHT_CYCLE_MS).toBe(36 * 60 * 1000);
		expect(DAY_PHASE_MS).toBe(24 * 60 * 1000);
	});

	it("normalizes overflowing and negative cycle times", () => {
		expect(normalizeCycleTime(DAY_NIGHT_CYCLE_MS)).toBe(0);
		expect(normalizeCycleTime(DAY_NIGHT_CYCLE_MS + 123)).toBe(123);
		expect(normalizeCycleTime(-1)).toBe(DAY_NIGHT_CYCLE_MS - 1);
	});

	it("classifies day and night", () => {
		expect(dayPhaseFor(0)).toBe("day");
		expect(dayPhaseFor(DAY_PHASE_MS - 1)).toBe("day");
		expect(dayPhaseFor(DAY_PHASE_MS)).toBe("night");
		expect(dayPhaseFor(DAY_NIGHT_CYCLE_MS - 1)).toBe("night");
	});

	it("extrapolates the clock from the last server sync", () => {
		const time: WorldTime = {
			cycle_time_ms: DAY_PHASE_MS - 1_000,
			cycle_length_ms: DAY_NIGHT_CYCLE_MS,
			day_length_ms: DAY_PHASE_MS,
			night_length_ms: DAY_NIGHT_CYCLE_MS - DAY_PHASE_MS,
			phase: "day",
			server_time_ms: 10_000,
		};

		expect(cycleTimeNow(time, 11_000)).toBe(DAY_PHASE_MS);
		expect(dayPhaseNow(time, 11_000)).toBe("night");
		expect(dayPhaseNow(time, 500)).toBe("day");
	});
});

describe("world clock reading", () => {
	it("maps the day phase to morning and afternoon hours", () => {
		expect(worldClockReading(timeAt(0), 0)).toMatchObject({
			phase: "day",
			clock: "06:00",
			nextPhase: "night",
		});
		expect(worldClockReading(timeAt(DAY_PHASE_MS / 2), 0).clock).toBe("14:00");
		expect(worldClockReading(timeAt(DAY_PHASE_MS - 1), 0).clock).toBe("21:59");
	});

	it("maps the night phase across midnight", () => {
		const nightStart = worldClockReading(timeAt(DAY_PHASE_MS), 0);
		expect(nightStart).toMatchObject({
			phase: "night",
			clock: "22:00",
			nextPhase: "day",
		});
		expect(
			worldClockReading(timeAt(DAY_PHASE_MS + NIGHT_PHASE_MS / 2), 0).clock,
		).toBe("02:00");
		expect(worldClockReading(timeAt(DAY_NIGHT_CYCLE_MS - 1), 0).clock).toBe(
			"05:59",
		);
	});

	it("counts down to the next phase", () => {
		expect(worldClockReading(timeAt(0), 0).msUntilNextPhase).toBe(DAY_PHASE_MS);
		expect(worldClockReading(timeAt(DAY_PHASE_MS), 0).msUntilNextPhase).toBe(
			NIGHT_PHASE_MS,
		);
	});

	it("extrapolates from the server snapshot", () => {
		const reading = worldClockReading(timeAt(DAY_PHASE_MS - 1_000), 1_000);
		expect(reading.phase).toBe("night");
		expect(reading.clock).toBe("22:00");
		expect(reading.msUntilNextPhase).toBe(NIGHT_PHASE_MS);
	});

	it("formats countdowns as m:ss", () => {
		expect(formatClockCountdown(0)).toBe("0:00");
		expect(formatClockCountdown(65_000)).toBe("1:05");
		expect(formatClockCountdown(DAY_PHASE_MS)).toBe("24:00");
	});
});
