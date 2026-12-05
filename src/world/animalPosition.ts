import type { Channel } from "phoenix";
import type { ActiveFarm } from "../../shared/types";
import { useGameStore } from "../store";

export type AnimalPosition = { id: number; x: number; y: number; facing_right: boolean };

export function pushAnimalPosition(
	channel: Channel,
	id: number,
	from: { x: number; y: number },
	to: { x: number; y: number },
	isCurrent: () => boolean,
	done: (saved: boolean) => void,
): void {
	channel.push("animalCheckpoint", { id, from_x: from.x, from_y: from.y, ...to })
		.receive("ok", (position) => {
			done(true);
			if (isCurrent()) receiveAnimalPosition(position);
		})
		.receive("error", () => done(false))
		.receive("timeout", () => done(false));
}

export function receiveAnimalInventory(owner: string, animals: ActiveFarm["animals"]): void {
	const state = useGameStore.getState();
	const farm = state.activeFarm;
	if (farm?.owner === owner) state.setActiveFarm({ ...farm, animals });
}

export function receiveAnimalPosition(position: AnimalPosition): void {
	const state = useGameStore.getState();
	const farm = applyAnimalPosition(state.activeFarm, position);
	if (farm) state.setActiveFarm(farm);
}

/** A position broadcast never adds an animal removed by a later farm action. */
export function applyAnimalPosition(farm: ActiveFarm | null, position: AnimalPosition): ActiveFarm | null {
	if (!farm?.placed_animals?.some((animal) => animal.id === position.id)) return null;
	return {
		...farm,
		placed_animals: farm.placed_animals.map((animal) =>
			animal.id === position.id ? { ...animal, ...position } : animal),
	};
}
