import type { NpcQuestStatus } from "../../shared/types";
import { type FarmActionAck, farmChannelFor, reasonOf } from "../socket";
import { useGameStore } from "../store";
import { useNpcStore } from "./npcStore";

/** Owner-only: records that the farmhand's welcome has been shown. */
export function emitNpcIntroSeen(
	owner: string,
	cb?: (res: FarmActionAck) => void,
): void {
	const channel = farmChannelFor(owner);
	if (!channel) {
		cb?.({ ok: false, error: "not visiting farm" });
		return;
	}

	channel
		.push("npcIntroSeen", {})
		.receive("ok", (payload: unknown) => {
			const { npc } = (payload ?? {}) as { npc?: NpcQuestStatus };
			if (npc) useNpcStore.getState().setStatus(npc);
			cb?.({ ok: true, npc });
		})
		.receive("error", (payload: unknown) =>
			cb?.({ ok: false, error: reasonOf(payload) ?? "Could not talk to him" }),
		)
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}

/**
 * Owner-only: hands a ten-crop batch to the farmhand. He pays market price and
 * reports the credited balance, which replaces the local total.
 */
export function emitNpcSell(
	owner: string,
	item: string,
	cb?: (res: FarmActionAck) => void,
): void {
	const channel = farmChannelFor(owner);
	if (!channel) {
		cb?.({ ok: false, error: "not visiting farm" });
		return;
	}

	channel
		.push("npcSell", { item })
		.receive("ok", (payload: unknown) => {
			const { npc, balance } = (payload ?? {}) as {
				npc?: NpcQuestStatus;
				balance?: number;
			};
			if (npc) useNpcStore.getState().setStatus(npc);
			cb?.({ ok: true, npc, balance });
		})
		.receive("error", (payload: unknown) =>
			cb?.({ ok: false, error: reasonOf(payload) ?? "Could not sell" }),
		)
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}

export function emitStorylineAdvance(
	owner: string,
	stage: string,
	cb?: (res: FarmActionAck) => void,
): void {
	const channel = farmChannelFor(owner);
	if (!channel) {
		cb?.({ ok: false, error: "not visiting farm" });
		return;
	}

	channel
		.push("storylineAction", { action: "advance", stage })
		.receive("ok", (payload: unknown) => {
			const { npc } = (payload ?? {}) as { npc?: NpcQuestStatus };
			if (npc) useNpcStore.getState().setStatus(npc);
			cb?.({ ok: true, npc });
		})
		.receive("error", (payload: unknown) =>
			cb?.({ ok: false, error: reasonOf(payload) ?? "Could not advance" }),
		)
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}

export function emitStorylineUnlockTrain(
	owner: string,
	cb?: (res: FarmActionAck) => void,
): void {
	const channel = farmChannelFor(owner);
	if (!channel) {
		cb?.({ ok: false, error: "not visiting farm" });
		return;
	}

	channel
		.push("storylineAction", { action: "unlock_train" })
		.receive("ok", (payload: unknown) => {
			const { farm, npc } = (payload ?? {}) as {
				farm?: import("../../shared/types").ActiveFarm;
				npc?: NpcQuestStatus;
			};
			if (farm) useGameStore.getState().setActiveFarm(farm);
			if (npc) useNpcStore.getState().setStatus(npc);
			cb?.({ ok: true, farm, npc });
		})
		.receive("error", (payload: unknown) =>
			cb?.({ ok: false, error: reasonOf(payload) ?? "Could not unlock" }),
		)
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}
