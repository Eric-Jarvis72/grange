import type { ActiveFarm } from "../../shared/types";
import { useVoiceTelemetry } from "./voice/useVoiceTelemetry";

export interface WorldTelemetry {
	attrs: Record<string, string | number>;
}

/**
 * Collects the `data-*` tags e2e tests read from the world root.
 *
 * This keeps `FarmMap` small and gives the voice, peer, NPC, and sprinkler
 * telemetry one place to grow.
 */
export function useWorldTelemetry(input: {
	hubPeers: string[];
	farmPeers: string[];
	npcStage: string;
	farm: ActiveFarm | null;
}): WorldTelemetry {
	const voice = useVoiceTelemetry();
	const sprinklers = (input.farm?.sprinklers ?? [])
		.map((sprinkler) => `${sprinkler.x},${sprinkler.y}`)
		.join(";");

	return {
		attrs: {
			"data-hub-peers": input.hubPeers.join(","),
			"data-farm-peers": input.farmPeers.join(","),
			"data-npc-stage": input.npcStage,
			...voice.attrs,
			"data-sprinklers": sprinklers,
		},
	};
}
