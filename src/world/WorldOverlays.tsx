import type { ActiveFarm } from "../../shared/types";
import { FarmSign, type useFarmSign } from "./FarmSign";
import { SleepVoteToast } from "./SleepVoteToast";
import { VoiceHud } from "./voice/VoiceHud";
import { WorldClock } from "./WorldClock";

/** Always-mounted HUD overlays shared by every world scene. */
export function WorldOverlays({
	farm,
	sign,
	isOwner,
}: {
	farm: ActiveFarm | null;
	sign: ReturnType<typeof useFarmSign>;
	isOwner: boolean;
}) {
	return (
		<>
			<WorldClock />
			<SleepVoteToast />
			<VoiceHud />
			{farm && sign.owner === farm.owner && (
				<FarmSign
					owner={farm.owner}
					text={farm.sign_text}
					editable={isOwner}
					onClose={sign.close}
				/>
			)}
		</>
	);
}
