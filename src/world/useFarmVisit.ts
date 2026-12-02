import { useEffect } from "react";
import { emitLeaveFarm, emitPauseFarmVisit, emitVisitFarm } from "../socket";
import type { WorldArea } from "./WalkingScene";

type NavigateFn = (to: string, options?: { replace?: boolean }) => void;

/**
 * Keeps the `farm:<owner>` channel in step with the area the player is in.
 *
 * The farm snapshot feeds the HUD and `data-world-ready` even when the world
 * boots into a hub, so the farm is joined first and presence is only paused
 * afterwards. Unmounting the world clears the room and the local presence.
 */
export function useFarmVisit(
	target: string | undefined,
	area: WorldArea,
	navigate: NavigateFn,
): void {
	useEffect(() => {
		if (!target) return;

		const onFarm = area === "Farm";
		emitVisitFarm(
			target,
			(res) => {
				if (!res.ok) navigate("/dashboard", { replace: true });
			},
			onFarm,
		);
		if (!onFarm) emitPauseFarmVisit();
	}, [target, area, navigate]);

	useEffect(() => () => emitLeaveFarm(), []);
}
