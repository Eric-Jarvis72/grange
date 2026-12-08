import * as ex from "excalibur";
import type { FarmToolId } from "../../shared/farm";
import type { ActiveFarm } from "../../shared/types";
import { isChatComposing } from "../chat/chatStore";
import { isEmoteWheelOpen } from "../emotes/emoteStore";
import { isInventoryBlockingInput } from "../inventory/inventoryStore";
import { farmToolForItem } from "../inventory/items";
import { isNightNow, useGameStore } from "../store";
import { AnimalLayer } from "./AnimalLayer";
import { AnimalPlacementPreview } from "./AnimalPlacementPreview";
import { BlockRegistry } from "./blocking";
import { useComboStore } from "./comboStore";
import { CropLayer } from "./cropLayer";
import { FarmBarn } from "./FarmBarn";
import { canOpenFarmEmotes, FarmEmotes } from "./farmSceneEmotes";
import { playFarmerAction } from "./farmerSprite";
import { FarmRider } from "./farmRider";
import { FarmPlacementPreview } from "./FarmPlacementPreview";
import { FarmTravel } from "./FarmTravel";
import { FencePlacementPreview } from "./FencePlacementPreview";
import { performFarmAction } from "./farmActionRunner";
import { ComboController } from "./farmCombo";
import { FarmFishing } from "./farmFishing";
import type { FarmHudSnapshot } from "./farmHud";
import { FarmNpc } from "./farmNpc";
import { useNpcStore } from "./npcStore";
import { canEditFarm } from "./farmPermissions";
import { canRearrangeProps } from "./farmPropActions";
import { FarmPropLayer } from "./farmPropLayer";
import { FarmSceneHud } from "./farmSceneHud";
import { clearStalePlacements, farmActionOnSpace } from "./farmSceneInput";
import { updateFarmInteractions } from "./farmSceneInteractions";
import { pauseFarmScene } from "./farmScenePause";
import { FarmScenePresence } from "./farmScenePresence";
import { createFarmPlayer, freezeFarmPlayer, moveFarmPlayer } from "./farmSceneSetup";
import { FarmTileSync } from "./farmSceneTiles";
import { buildTerrain } from "./farmTerrain";
import { FarmToolInput } from "./farmToolInput";
import { selectedFarmItem } from "./fenceActions";
import { FenceLayer } from "./fenceRendering";
import { FrameClock } from "./frameClock";
import { HorseRiding } from "./horseRiding";
import { InputManager } from "./InputManager";
import { MAP_HEIGHT, MAP_WIDTH, props } from "./mapData";
import { SprinklerPlacementPreview } from "./SprinklerPlacementPreview";
import { farmWalkObstacles, setFarmLandLevel } from "./sceneObstacles";
import { SprinklerLayer } from "./sprinklerRendering";
import { SweepFx } from "./sweepFx";
import { StorylineSign } from "./storylineSign";
import { findTrainRest, TrainController } from "./train";
import type { SceneActivationData, WorldArea } from "./WalkingScene";

export class FarmMapScene extends ex.Scene<SceneActivationData> {
	onFarmUpdate: ((snapshot: FarmHudSnapshot) => void) | null = null;

	private inputManager!: InputManager;
	private player!: ex.Actor;
	private sheet!: ex.SpriteSheet;
	private terrain!: ex.TileMap;
	private tileSync!: FarmTileSync;
	private readonly crops = new CropLayer(this);
	private readonly sweepFx = new SweepFx(this);
	private readonly combo = new ComboController();
	private readonly blocks = new BlockRegistry();
	private readonly fences = new FenceLayer(this, this.blocks);
	private readonly farmProps = new FarmPropLayer(this, this.blocks);
	private readonly placement = new FarmPlacementPreview(this, this.farmProps);
	private readonly fencePlacement = new FencePlacementPreview(this);
	private readonly sprinklers = new SprinklerLayer(this);
	private readonly animals = new AnimalLayer(this, () => this.isOwner);
	private readonly animalPlacement = new AnimalPlacementPreview(this);
	private readonly sprinklerPlacement = new SprinklerPlacementPreview(this);
	private toolInput!: FarmToolInput;
	private readonly hud = new FarmSceneHud((s) => this.onFarmUpdate?.(s));
	private deactivated = false;
	private readonly travel: FarmTravel;
	private readonly riding: HorseRiding;
	private readonly barn: FarmBarn;
	private readonly fishing: FarmFishing;
	private npc?: FarmNpc;
	private train!: TrainController;
	private sign!: StorylineSign;
	private presence?: FarmScenePresence;
	private rider!: FarmRider;
	private emotes!: FarmEmotes;
	private paused = false;
	/** Wall-clock gameplay step; see `frameClock.ts`. */
	private readonly frameClock = new FrameClock();

	constructor(
		private readonly owner: string,
		private readonly isOwner: boolean,
		onPromptChange: (prompt: string | null) => void,
		onAreaChange: (area: WorldArea) => void,
		onFish: () => void,
		private readonly onOpenHouse: () => void,
		private readonly onTalkToNpc: () => void,
		private readonly onOpenBrewery: () => void,
		private readonly onOpenSign: () => void,
		onOpenTravel: () => void,
		private readonly onOpenSignTravel?: () => void,
	) {
		super();
		this.fishing = new FarmFishing(isOwner, onFish, (prompt) =>
			onPromptChange(prompt),
		);
		this.travel = new FarmTravel(
			(p) => this.fishing.setTravelPrompt(p),
			onAreaChange,
			onOpenTravel,
			isNightNow,
		);
		this.riding = new HorseRiding((prompt) =>
			this.fishing.setRidePrompt(prompt),
		);
		this.barn = new FarmBarn(isOwner);
	}

	override onInitialize(engine: ex.Engine): void {
		this.backgroundColor = ex.Color.fromHex("#79a44d");
		this.inputManager = new InputManager();

		const terrain = buildTerrain(useGameStore.getState().activeFarm?.land_level ?? 0);
		this.sheet = terrain.sheet;
		this.terrain = terrain.tileMap;
		this.add(this.terrain);

		this.tileSync = new FarmTileSync({ terrain: this.terrain, sheet: this.sheet, crops: this.crops });

		// Populate saved farm props and their collision/tool footprints.
		const farm = useGameStore.getState().activeFarm;
		setFarmLandLevel(farm?.land_level ?? 0);
		this.syncFarmLayers(farm);
		this.tileSync.syncLandLevel(farm);

		// The train is animated separately from the static prop layer.
		this.train = new TrainController(findTrainRest(props), this);
		this.sign = new StorylineSign(this);

		this.player = createFarmPlayer(this);
		this.rider = new FarmRider(this, this.player, this.riding, this.inputManager);
		this.presence = new FarmScenePresence(this, this.player, (t) => this.hud.report(t));
		this.npc = new FarmNpc(this);
		this.emotes = new FarmEmotes(this.player, () =>
			canOpenFarmEmotes(this.paused, this.fishing.isPaused, this.train.isParked()),
		);

		// Populate the grazing horses.
		this.riding.spawn(this, farmWalkObstacles);

		this.toolInput = new FarmToolInput({
			owner: this.owner,
			player: this.player,
			blocks: this.blocks,
			farmProps: this.farmProps,
			barn: this.barn,
			placement: this.placement,
			fencePlacement: this.fencePlacement,
			sprinklerPlacement: this.sprinklerPlacement,
			animalPlacement: this.animalPlacement,
			animals: this.animals,
			canEdit: () => canEditFarm(useGameStore.getState().activeFarm, this.isOwner),
			canRearrangeProps: () => canRearrangeProps(this.isOwner),
			isDeactivated: () => this.deactivated,
			report: (msg) => this.hud.report(msg),
			reportReadOnly: () => this.hud.report("The owner has visitor editing off."),
			updateHover: (pos) => this.hud.hover(pos),
			performAction: (c, r) => this.performAction(c, r),
			bonkAt: (pos) => this.presence?.bonkAt(pos.x, pos.y) ?? false,
			sign: this.sign,
			onUseSign: this.onOpenSignTravel,
		});
		this.toolInput.attach(engine);
		engine.input.pointers.primary.on("down", () => playFarmerAction(this.player));

		this.camera.pos = ex.vec(MAP_WIDTH / 2, MAP_HEIGHT / 2);
		this.setHeldTool(farmToolForItem(selectedFarmItem()));
	}

	setHeldTool(tool: FarmToolId | null): void {
		this.hud.setTool(tool);
	}

	/** The hotbar reports a slot change so the combo tracker grants its grace. */
	noteHotbarSwap(): void {
		this.combo.noteHotbarSwap();
	}

	override onActivate(
		context: ex.SceneActivationContext<SceneActivationData>,
	): void {
		if (this.deactivated) this.inputManager = new InputManager();
		this.deactivated = false;
		this.paused = false;
		this.frameClock.reset();
		this.travel.activate();
		if (context.data?.spawn) {
			this.player.pos = ex.vec(context.data.spawn.x, context.data.spawn.y);
		}
		const hasTrain = useGameStore.getState().activeFarm?.has_train !== false;
		this.train.setVisible(hasTrain);
		this.train.reset(context.data?.trainArriving ?? false);
		this.sign.syncVisibility(hasTrain, useNpcStore.getState().status?.stage);
		this.presence?.update(0);
		this.emotes.attach();
	}

	override onPreUpdate(engine: ex.Engine, _delta: number): void {
		const step = this.frameClock.step();
		if (this.emotes.handle(this.inputManager)) return;
		const blocked = isInventoryBlockingInput() || isChatComposing();
		clearStalePlacements(
			selectedFarmItem(), blocked, this.placement, this.fencePlacement, this.sprinklerPlacement, this.animalPlacement,
		);
		const farm = useGameStore.getState().activeFarm;
		this.train.setVisible(farm?.has_train !== false);
		this.train.update(step);
		this.player.graphics.visible = this.train.isParked() && !this.riding.isMounted();
		this.tileSync.syncLandLevel(farm);
		this.syncFarmLayers(farm);
		this.sprinklers.update(step);
		this.animals.update(step);
		this.presence?.update(step);

		// Freeze and hide the player while the inventory modal or the chat
		// composer captures input, while a farmhouse/train/barn menu is open,
		// while the fishing overlay is open, or while the train carries them.
		// Swallow interact presses so closing an overlay doesn't immediately
		// reopen the barn.
		if (
			this.paused ||
			blocked ||
			isEmoteWheelOpen() ||
			this.fishing.isPaused ||
			!this.train.isParked()
		) {
			freezeFarmPlayer(this.player, this.inputManager);
			return;
		}

		this.emotes.cancelOnAction(this.inputManager);
		moveFarmPlayer(
			this.player, this.camera, engine, this.riding,
			this.inputManager.getMovementVector(), step, this.combo.moveSpeed,
			farm?.land_level ?? 0, this.hud.landBorderHint, (pos) => this.hud.trackPlayer(pos),
		);

		this.rider.update();

		updateFarmInteractions({
			owner: this.owner,
			isOwner: this.isOwner,
			player: this.player,
			input: this.inputManager,
			train: this.train,
			travel: this.travel,
			barn: this.barn,
			fishing: this.fishing,
			riding: this.riding,
			farmProps: this.farmProps,
			farm,
			npc: this.npc,
			step,
			npcStatus: useNpcStore.getState().status,
			sign: this.sign,
			onTalkToNpc: this.onTalkToNpc,
			onOpenHouse: this.onOpenHouse,
			onOpenBrewery: this.onOpenBrewery,
			onOpenSign: this.onOpenSign,
			onUseSign: this.onOpenSignTravel,
			report: (message) => this.hud.report(message),
		});

		if (canEditFarm(farm, this.isOwner))
			farmActionOnSpace(this.inputManager, this.player.pos, (column, row) =>
				this.performAction(column, row),
			);
		const changed = this.tileSync.sync(useGameStore.getState().activeFarm);
		if (changed) this.hud.refresh();
		this.tileSync.syncGrowing(useGameStore.getState().activeFarm, Date.now());
		this.sweepFx.update(step);
		this.combo.update();
	}

	/** Freezes the scene while the fishing overlay is open. */
	setOverlayPaused(paused: boolean): void {
		this.paused = paused;
		this.fishing.setPaused(paused);
		pauseFarmScene(this.inputManager, this.player, paused);
	}

	/** Freezes movement while a farmhouse, brewery, or train-menu overlay is open. */
	setMenuPaused(paused: boolean): void {
		this.paused = paused;
		pauseFarmScene(this.inputManager, this.player, paused);
	}

	/** Plays the train's departure, resolving once it has left the screen. */
	async departTrain(): Promise<void> {
		if (!this.train.canBoard()) return;
		await new Promise<void>((resolve) => this.train.depart(resolve));
	}

	override onDeactivate(): void {
		this.deactivated = true;
		this.emotes.detach();
		for (const p of [this.placement, this.fencePlacement, this.sprinklerPlacement, this.animalPlacement]) p.clear();
		this.toolInput?.clear();
		this.inputManager?.destroy();
		this.travel.deactivate();
		this.riding.deactivate(this.player);
		this.presence?.clear();
		useComboStore.getState().clearCombo();
	}

	/** Mirrors the authoritative farm snapshot into the per-object layers. */
	private syncFarmLayers(farm: ActiveFarm | null): void {
		this.farmProps.set(farm?.prop_overrides ?? [], farm?.has_train !== false, farm?.sign_text ?? "");
		this.fences.set(farm?.fences ?? [], farm?.gates ?? []);
		this.sprinklers.set(farm?.sprinklers ?? []);
		this.animals.set(farm, this.blocks);
	}

	private performAction(column: number, row: number): void {
		performFarmAction(this.owner, this.combo, this.sweepFx, column, row, {
			message: (text) => this.hud.report(text),
			shake: () => this.camera.shake(2, 2, 180),
		});
	}
}
