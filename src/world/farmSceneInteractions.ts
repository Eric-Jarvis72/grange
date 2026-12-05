import type * as ex from "excalibur";
import type { ActiveFarm, NpcQuestStatus } from "../../shared/types";
import type { FarmBarn } from "./FarmBarn";
import type { FarmTravel } from "./FarmTravel";
import type { FarmFishing } from "./farmFishing";
import type { FarmNpc } from "./farmNpc";
import { npcPrompt } from "./farmNpcPosition";
import type { FarmPropLayer } from "./farmPropLayer";
import { nearbyGate, toggleGate } from "./gateInteraction";
import type { HorseRiding } from "./horseRiding";
import type { InputManager } from "./InputManager";
import {
	isNearFarmSign,
	shouldShowFarmSign,
	type StorylineSign,
} from "./storylineSign";
import type { TrainController } from "./train";

export interface FarmInteractionArgs {
	owner: string;
	isOwner: boolean;
	player: ex.Actor;
	input: InputManager;
	train: TrainController;
	travel: FarmTravel;
	barn: FarmBarn;
	fishing: FarmFishing;
	riding: HorseRiding;
	farmProps: FarmPropLayer;
	farm: ActiveFarm | null;
	step: number;
	npc?: FarmNpc;
	npcStatus?: NpcQuestStatus | null;
	sign?: StorylineSign;
	onTalkToNpc: () => void;
	onOpenHouse: () => void;
	onOpenBrewery: () => void;
	signPrompt?: string | null;
	onUseSign?: () => void;
	report: (text: string) => void;
}

/** Resolves the frame's gate, farmhand, house, barn, brewery, horse, sign, and fishing input. */
export function updateFarmInteractions(args: FarmInteractionArgs): void {
	const hasTrain = args.farm?.has_train ?? true;
	args.train.setVisible(hasTrain);
	const showSign = shouldShowFarmSign(hasTrain, args.npcStatus?.stage);
	args.sign?.setVisible(showSign);
	const nearSign =
		showSign && isNearFarmSign(args.player.pos.x, args.player.pos.y);
	const signPrompt = nearSign
		? "Press E or Enter to read the travel sign"
		: null;

	const gate = nearbyGate(args.farm?.gates ?? [], args.player.pos);
	const house = args.farmProps.position("farmhouse");
	const npc = args.npc?.sync(args.isOwner, house, args.player.pos, args.step, args.farm?.land_level ?? 0) ?? null;
	const brewery = args.isOwner ? args.farmProps.position("brewery") : null;
	args.travel.update(
		args.player,
		args.input,
		args.train,
		gate?.prompt ?? args.barn.prompt(args.player, args.farmProps),
		npcPrompt(args.player.pos, npc),
		() => {
			args.npc?.talkTo(args.player.pos);
			args.onTalkToNpc();
		},
		args.travel.housePrompt(args.isOwner, args.player.pos, house),
		args.onOpenHouse,
		brewery,
		args.onOpenBrewery,
		signPrompt,
		args.onUseSign,
	);
	if (gate && args.input.consumePress("KeyE")) {
		toggleGate(args.owner, gate.gate, args.report);
	}
	args.barn.update(args.player, args.input, args.farmProps);
	args.riding.update(args.player, args.input);
	args.fishing.update(args.player.pos.y, args.input);
}
