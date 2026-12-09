import { freeSpaceFor } from "../inventory/inventorySpace";
import { useInventoryStore } from "../inventory/inventoryStore";
import { livestockProductAction } from "./livestockProductSocket";
import type * as ex from "excalibur";
import type { AnimalLayer } from "./AnimalLayer";
import { animalProducts, livestockProducts } from "./livestockProducts";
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
	animals: AnimalLayer;
	farm: ActiveFarm | null;
	step: number;
	npc?: FarmNpc;
	npcStatus?: NpcQuestStatus | null;
	sign?: StorylineSign;
	onTalkToNpc: () => void;
	onOpenHouse: () => void;
	onOpenBrewery: () => void;
	onOpenSign: () => void;
	onUseSign?: () => void;
	report: (text: string) => void;
}

/** Resolves the frame's gate, farmhand, house, barn, brewery, horse, sign, and fishing input. */
export function updateFarmInteractions(args: FarmInteractionArgs): void {
	const hasTrain = args.farm?.has_train ?? true;
	args.train.setVisible(hasTrain);
	const showSign = shouldShowFarmSign(hasTrain, args.npcStatus?.stage);
	args.sign?.setVisible(showSign);
	const nearStorySign =
		showSign && isNearFarmSign(args.player.pos.x, args.player.pos.y);

	const gate = nearbyGate(args.farm?.gates ?? [], args.player.pos);
	const house = args.farmProps.position("farmhouse");
	const npc =
		args.npc?.sync(
			args.isOwner,
			house,
			args.player.pos,
			args.step,
			args.farm?.land_level ?? 0,
		) ?? null;
	const brewery = args.isOwner ? args.farmProps.position("brewery") : null;
	const sign = args.farmProps.position("sign");
	const farmSignPrompt =
		sign &&
		Math.hypot(args.player.pos.x - sign.x, args.player.pos.y - sign.y) <= 60
			? args.isOwner
				? "Press E to edit the farm sign"
				: "Press E to read the farm sign"
			: null;
	const animal = args.isOwner
		? args.animals.nearbyReady(args.player.pos)
		: undefined;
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
		nearStorySign
			? "Press E or Enter to read the travel sign"
			: (farmSignPrompt ??
					(animal
						? `Press E to ${animalProducts[animal.species].collect}`
						: null)),
		nearStorySign
			? args.onUseSign
			: farmSignPrompt
				? args.onOpenSign
				: animal
					? () => collectAnimalProduct(args, animal)
					: undefined,
	);
	if (gate && args.input.consumePress("KeyE")) {
		toggleGate(args.owner, gate.gate, args.report);
	}
	args.barn.update(args.player, args.input, args.farmProps);
	args.riding.update(args.player, args.input);
	args.fishing.update(args.player.pos.y, args.input);
}

function collectAnimalProduct(
	args: FarmInteractionArgs,
	animal: NonNullable<ReturnType<AnimalLayer["nearbyReady"]>>,
): void {
	const carried =
		animal.species === "hen" ? "egg" : animal.species === "cow" ? "milk" : null;
	if (carried && freeSpaceFor(useInventoryStore.getState(), carried) < 1) {
		args.report("Make room in your inventory first.");
		return;
	}
	void livestockProductAction(args.owner, "collect", animal.id).then(
		({ item, error }) =>
			args.report(
				item
					? `${livestockProducts[item].name} added to your ${carried ? "inventory" : "barn"}.`
					: (error ?? "Could not collect."),
			),
	);
}
