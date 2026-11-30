/**
 * Tuning for the arcade farming layer: the combo tracker and grid synergy
 * growth modifiers. Kept apart from the crop registry so balance changes read
 * as one list.
 */

/** Combo expires this long after the last valid action. */
export const COMBO_WINDOW_MS = 1_500;
/** Extra grace once per hotbar swap, so Scythe -> Plant -> Water chains feel good. */
export const COMBO_SWAP_GRACE_MS = 400;
/** The floating counter only appears once the chain is worth showing. */
export const COMBO_DISPLAY_MIN = 3;

export const COMBO_SPEED_TIER = 5;
export const COMBO_SPEED_BONUS = 0.1;
export const COMBO_SPREAD_TIER = 10;
export const COMBO_SPREAD_CHANCE = 0.15;
export const COMBO_MUTATION_TIER = 15;
export const COMBO_MUTATION_MULTIPLIER = 1.5;

/** Wheat "pack mentality": +5% growth speed per adjacent wheat, capped at +20%. */
export const WHEAT_PACK_PER_NEIGHBOR = 0.05;
export const WHEAT_PACK_CAP = 0.2;

/** Lettuce "moisture sponge": neighbours keep their watered state one stage. */
export const LETTUCE_MOISTURE_RETAIN_STAGES = 1;
export const LETTUCE_MOISTURE_DECAY_MULTIPLIER = 0.75;

/** Tomato "space hungry": crowding penalty and lettuce companion bonus. */
export const TOMATO_CROWD_PENALTY = 0.2;
export const TOMATO_COMPANION_BONUS = 0.15;

export type ComboTier = "none" | "speed" | "spread" | "mutation";

export function comboTier(comboCount: number): ComboTier {
	if (comboCount >= COMBO_MUTATION_TIER) return "mutation";
	if (comboCount >= COMBO_SPREAD_TIER) return "spread";
	if (comboCount >= COMBO_SPEED_TIER) return "speed";
	return "none";
}

/** Player movement multiplier while on farm tiles. */
export function comboMoveMultiplier(comboCount: number): number {
	return comboTier(comboCount) === "none" ? 1 : 1 + COMBO_SPEED_BONUS;
}

/** Chance to auto-apply a water/scythe action to one valid orthogonal neighbour. */
export function comboSpreadChance(comboCount: number): number {
	const tier = comboTier(comboCount);
	return tier === "spread" || tier === "mutation" ? COMBO_SPREAD_CHANCE : 0;
}

export function comboMutationMultiplier(comboCount: number): number {
	return comboTier(comboCount) === "mutation" ? COMBO_MUTATION_MULTIPLIER : 1;
}

/** Effects of a combo bonus applied outward from a tile action. */
export interface ComboPerks {
	moveSpeed: number;
	spreadChance: number;
	mutationMultiplier: number;
	tier: ComboTier;
}

export function comboPerks(comboCount: number): ComboPerks {
	return {
		tier: comboTier(comboCount),
		moveSpeed: comboMoveMultiplier(comboCount),
		spreadChance: comboSpreadChance(comboCount),
		mutationMultiplier: comboMutationMultiplier(comboCount),
	};
}

/**
 * The global day/night clock. A full cycle is 36 real-world minutes: 24 of day
 * and 12 of night. The server is authoritative; clients extrapolate between
 * syncs so lighting stays smooth.
 */
export const DAY_PHASE_MS = 24 * 60 * 1000;
export const NIGHT_PHASE_MS = 12 * 60 * 1000;
export const DAY_NIGHT_CYCLE_MS = DAY_PHASE_MS + NIGHT_PHASE_MS;

export type DayPhase = "day" | "night";

/** The clock snapshot broadcast by the server and attached to farm views. */
export interface WorldTime {
	cycle_time_ms: number;
	cycle_length_ms: number;
	day_length_ms: number;
	night_length_ms: number;
	phase: DayPhase;
	server_time_ms: number;
}

/** Wraps any cycle time into `[0, DAY_NIGHT_CYCLE_MS)`. */
export function normalizeCycleTime(cycleTimeMs: number): number {
	const cycle = DAY_NIGHT_CYCLE_MS;
	return ((cycleTimeMs % cycle) + cycle) % cycle;
}

export function dayPhaseFor(cycleTimeMs: number): DayPhase {
	return normalizeCycleTime(cycleTimeMs) < DAY_PHASE_MS ? "day" : "night";
}

/** Extrapolate the server clock to a client-side wall-clock time. */
export function cycleTimeNow(
	time: WorldTime,
	nowMs: number = Date.now(),
): number {
	return normalizeCycleTime(time.cycle_time_ms + (nowMs - time.server_time_ms));
}

export function dayPhaseNow(
	time: WorldTime,
	nowMs: number = Date.now(),
): DayPhase {
	return dayPhaseFor(cycleTimeNow(time, nowMs));
}

/** The in-game hour at which the day phase opens. */
export const DAY_START_HOUR = 6;

/**
 * A human-readable reading of the world clock. The 24-minute day spans 16
 * in-game hours (06:00-22:00) and the 12-minute night spans the rest
 * (22:00-06:00), keeping the same 40 in-game minutes per real minute.
 */
export interface WorldClockReading {
	phase: DayPhase;
	/** In-game time as 24-hour `HH:MM`. */
	clock: string;
	/** The phase that starts when the countdown reaches zero. */
	nextPhase: DayPhase;
	/** Milliseconds until the next phase begins. */
	msUntilNextPhase: number;
}

const MINUTES_PER_HOUR = 60;
const SECONDS_PER_MINUTE = 60;
const MINUTES_PER_DAY = 24 * MINUTES_PER_HOUR;
const DAY_START_MINUTE = DAY_START_HOUR * MINUTES_PER_HOUR;
const DAY_SPAN_MINUTES = 16 * MINUTES_PER_HOUR;
const NIGHT_SPAN_MINUTES = 8 * MINUTES_PER_HOUR;

function formatInGameClock(totalMinutes: number): string {
	const wrapped =
		((Math.floor(totalMinutes) % MINUTES_PER_DAY) + MINUTES_PER_DAY) %
		MINUTES_PER_DAY;
	const hours = Math.floor(wrapped / MINUTES_PER_HOUR);
	const minutes = wrapped % MINUTES_PER_HOUR;
	return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}`;
}

/** Reads the extrapolated clock as an in-game time and a phase countdown. */
export function worldClockReading(
	time: WorldTime,
	nowMs: number = Date.now(),
): WorldClockReading {
	const cycleTime = cycleTimeNow(time, nowMs);

	if (cycleTime < DAY_PHASE_MS) {
		const progress = cycleTime / DAY_PHASE_MS;
		return {
			phase: "day",
			clock: formatInGameClock(DAY_START_MINUTE + progress * DAY_SPAN_MINUTES),
			nextPhase: "night",
			msUntilNextPhase: DAY_PHASE_MS - cycleTime,
		};
	}

	const progress = (cycleTime - DAY_PHASE_MS) / NIGHT_PHASE_MS;
	return {
		phase: "night",
		clock: formatInGameClock(
			DAY_START_MINUTE + DAY_SPAN_MINUTES + progress * NIGHT_SPAN_MINUTES,
		),
		nextPhase: "day",
		msUntilNextPhase: DAY_NIGHT_CYCLE_MS - cycleTime,
	};
}

/** Formats a millisecond duration as `m:ss` for the phase countdown. */
export function formatClockCountdown(ms: number): string {
	const totalSeconds = Math.max(0, Math.ceil(ms / 1000));
	const minutes = Math.floor(totalSeconds / SECONDS_PER_MINUTE);
	const seconds = totalSeconds % SECONDS_PER_MINUTE;
	return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
