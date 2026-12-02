import { SleepVoteToast } from "./SleepVoteToast";
import { WorldClock } from "./WorldClock";

/** Always-mounted HUD overlays shared by every world scene. */
export function WorldOverlays() {
	return (
		<>
			<WorldClock />
			<SleepVoteToast />
		</>
	);
}
