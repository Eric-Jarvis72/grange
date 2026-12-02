import { useEffect, useState } from "react";
import { subscribeFarmPeers } from "./farmPresence";
import { leaveHub, subscribeHubPeers } from "./hubClient";

/**
 * Tracks hub and farm visitor names for HUD telemetry and e2e test tags.
 */
export function useFarmPeers(): { hubPeers: string[]; farmPeers: string[] } {
	const [hubPeers, setHubPeers] = useState<string[]>([]);
	const [farmPeers, setFarmPeers] = useState<string[]>([]);

	useEffect(() => subscribeHubPeers(setHubPeers), []);
	useEffect(() => subscribeFarmPeers(setFarmPeers), []);
	useEffect(() => () => leaveHub(), []);

	return { hubPeers, farmPeers };
}
