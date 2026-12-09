import type { ActiveFarm, FarmAction } from "../../shared/types";
import type { CatalystAck, FarmActionAck } from "../socket";
import { reasonOf } from "../socketReason";
import { receiveAnimalInventory } from "./animalPosition";
import { farmChannelFor } from "./farmSocket";

export function emitFarmAction(
	owner: string,
	action: FarmAction,
	cb?: (res: FarmActionAck) => void,
): void {
	const channel = farmChannelFor(owner);
	if (!channel) {
		cb?.({ ok: false, error: "not visiting farm" });
		return;
	}

	channel
		.push("farmAction", { action })
		.receive("ok", (payload: unknown) => {
			const data = (payload ?? {}) as Pick<Partial<ActiveFarm>, "animals"> & {
				seeds?: Record<string, number>;
			};
			if (data.animals && action.kind.endsWith("_animal"))
				receiveAnimalInventory(owner, data.animals);
			cb?.({ ok: true, ...data });
		})
		.receive("error", (payload: unknown) => {
			const seeds = (payload as { seeds?: Record<string, number> } | null)
				?.seeds;
			cb?.({
				ok: false,
				error: reasonOf(payload) ?? "Invalid action",
				seeds,
			});
		})
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}

/** Owner-only: consumes a catalyst and queues its next-dawn transformation. */
export function emitUseCatalyst(
	owner: string,
	item: string,
	cb?: (res: CatalystAck) => void,
): void {
	const channel = farmChannelFor(owner);
	if (!channel) {
		cb?.({ ok: false, error: "not visiting farm" });
		return;
	}

	channel
		.push("useCatalyst", { item })
		.receive("ok", (payload: unknown) => {
			const data = (payload ?? {}) as {
				pending?: CatalystAck["pending"];
				items?: Record<string, number>;
			};
			cb?.({ ok: true, ...data });
		})
		.receive("error", (payload: unknown) => {
			const items = (payload as { items?: Record<string, number> } | null)
				?.items;
			cb?.({
				ok: false,
				error: reasonOf(payload) ?? "Could not use catalyst",
				items,
			});
		})
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}
