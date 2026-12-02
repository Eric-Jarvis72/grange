import type * as ex from "excalibur";
import type { ActiveFarm } from "../../shared/types";
import type { FarmBarn } from "./FarmBarn";
import type { FarmTravel } from "./FarmTravel";
import type { FarmFishing } from "./farmFishing";
import type { FarmNpc } from "./farmNpc";
import { npcPrompt } from "./farmNpcPosition";
import type { FarmPropLayer } from "./farmPropLayer";
import { nearbyGate, toggleGate } from "./gateInteraction";
import type { HorseRiding } from "./horseRiding";
import type { InputManager } from "./InputManager";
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
	npc?: FarmNpc;
	onTalkToNpc: () => void;
	onOpenHouse: () => void;
	onOpenBrewery: () => void;
	report: (text: string) => void;
}

/** Resolves the frame's gate, farmhand, house, barn, horse, and fishing input. */
export function updateFarmInteractions(args: FarmInteractionArgs): void {
	const gate = nearbyGate(args.farm?.gates ?? [], args.player.pos);
	const house = args.farmProps.position("farmhouse");
	const npc = args.npc?.sync(args.isOwner, house) ?? null;
	const brewery = args.isOwner ? args.farmProps.position("brewery") : null;
	args.travel.update(
		args.player,
		args.input,
		args.train,
		gate?.prompt ?? args.barn.prompt(args.player, args.farmProps),
		npcPrompt(args.player.pos, npc),
		args.onTalkToNpc,
		args.travel.housePrompt(args.isOwner, args.player.pos, house),
		args.onOpenHouse,
		brewery,
		args.onOpenBrewery,
	);
	if (gate && args.input.consumePress("KeyE")) {
		toggleGate(args.owner, gate.gate, args.report);
	}
	args.barn.update(args.player, args.input, args.farmProps);
	args.riding.update(args.player, args.input);
	args.fishing.update(args.player.pos.y, args.input);
}
