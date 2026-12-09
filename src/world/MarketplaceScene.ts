import * as ex from "excalibur";
import { updateFarmerGraphics } from "./farmerSprite";
import type { MarketId } from "./marketData";
import {
	MARKETPLACE_CASINO_ENTRANCE,
	MARKETPLACE_LIVESTOCK_ENTRANCE,
	MARKETPLACE_BANK_ENTRANCE,
	MARKETPLACE_HARDWARE_ENTRANCE,
	MARKETPLACE_REALTOR_ENTRANCE,
	MARKETPLACE_COLUMNS,
	MARKETPLACE_MIN_COLUMN,
	MARKETPLACE_MIN_ROW,
	MARKETPLACE_PLAYER_SPAWN,
	MARKETPLACE_PRODUCE_MARKET_ENTRANCE,
	MARKETPLACE_ROWS,
	MARKETPLACE_SEED_MARKET_ENTRANCE,
	MARKETPLACE_TRAIN_STOP,
	MARKETPLACE_WIDTH,
	BUTCHER_ENTRANCE,
	marketplaceProps,
	marketplaceTerrainAt,
} from "./marketplaceData";
import { marketplaceImages } from "./marketplaceResources";
import { TILE_SIZE } from "./mapData";
import { marketplaceWalkObstacles } from "./sceneObstacles";
import { addProps, addTerrain } from "./sceneRendering";
import { findTrainRest, TrainController } from "./train";
import {
	MarketplaceWalt,
	marketWaltPosition,
	shouldShowMarketWalt,
	WALT_MARKET_SPAWN,
	WALT_REACH,
} from "./marketplaceWalt";
import { useGameStore } from "../store";
import { useNpcStore } from "./npcStore";
import {
	type SceneActivationData,
	WalkingScene,
	type WorldArea,
} from "./WalkingScene";

export class MarketplaceScene extends WalkingScene {
	private train?: TrainController;
	private walt?: MarketplaceWalt;
	private autoWaltShownStage: string | null = null;

	constructor(
		onPromptChange: (prompt: string | null) => void,
		onAreaChange: (area: WorldArea) => void,
		onOpenMarket: (market: MarketId) => void,
		onOpenTravel: () => void,
		onOpenRealtor: () => void,
		private readonly onTalkToWalt?: () => void,
	) {
		super({
			area: "Marketplace",
			spawn: ex.vec(MARKETPLACE_PLAYER_SPAWN.x, MARKETPLACE_PLAYER_SPAWN.y),
			hubArea: "marketplace",
			obstacles: marketplaceWalkObstacles,
			worldWidth: MARKETPLACE_WIDTH,
			worldMinX: MARKETPLACE_MIN_COLUMN * TILE_SIZE,
			worldMinY: MARKETPLACE_MIN_ROW * TILE_SIZE,
			interactions: [
				{
					position: ex.vec(MARKETPLACE_TRAIN_STOP.x, MARKETPLACE_TRAIN_STOP.y),
					prompt: "Press E to board the train",
					canInteract: () => this.train?.canBoard() ?? false,
					action: onOpenTravel,
				},
				{
					position: ex.vec(
						MARKETPLACE_BANK_ENTRANCE.x,
						MARKETPLACE_BANK_ENTRANCE.y,
					),
					destination: "bank",
					prompt: "Press E to enter the bank",
					radius: 72,
				},
				{
					position: ex.vec(
						MARKETPLACE_HARDWARE_ENTRANCE.x,
						MARKETPLACE_HARDWARE_ENTRANCE.y,
					),
					prompt: "Press E to shop at the hardware store",
					radius: 95,
					action: () => onOpenMarket("hardware"),
				},
				{
					position: ex.vec(
						MARKETPLACE_REALTOR_ENTRANCE.x,
						MARKETPLACE_REALTOR_ENTRANCE.y,
					),
					prompt: "Press E to visit the realtor",
					radius: 90,
					action: onOpenRealtor,
				},
				{
					position: ex.vec(
						MARKETPLACE_LIVESTOCK_ENTRANCE.x,
						MARKETPLACE_LIVESTOCK_ENTRANCE.y,
					),
					destination: "livestock-market",
					prompt: "Press E to enter the livestock market",
					radius: 72,
				},
				{
					position: ex.vec(
						MARKETPLACE_CASINO_ENTRANCE.x,
						MARKETPLACE_CASINO_ENTRANCE.y,
					),
					destination: "casino",
					prompt: "Press E to enter the casino",
					radius: 105,
				},
				{
					position: ex.vec(
						MARKETPLACE_SEED_MARKET_ENTRANCE.x,
						MARKETPLACE_SEED_MARKET_ENTRANCE.y,
					),
					prompt: "Press E to enter the seed market",
					radius: 95,
					action: () => onOpenMarket("seed"),
				},
				{
					position: ex.vec(
						MARKETPLACE_PRODUCE_MARKET_ENTRANCE.x,
						MARKETPLACE_PRODUCE_MARKET_ENTRANCE.y,
					),
					prompt: "Press E to enter the produce market",
					radius: 95,
					action: () => onOpenMarket("produce"),
				},
				{
					position: ex.vec(BUTCHER_ENTRANCE.x, BUTCHER_ENTRANCE.y),
					prompt: "Press E to visit the butcher",
					radius: 65,
					action: () => onOpenMarket("butcher"),
				},
				{
					position: ex.vec(WALT_MARKET_SPAWN.x, WALT_MARKET_SPAWN.y),
					prompt: "Press E or Enter to talk to Walt",
					canInteract: () => {
						const hasTrain =
							useGameStore.getState().activeFarm?.has_train ?? true;
						const stage = useNpcStore.getState().status?.stage;
						if (!shouldShowMarketWalt(hasTrain, stage)) return false;
						const pos = marketWaltPosition(stage);
						return this.player.pos.distance(ex.vec(pos.x, pos.y)) <= WALT_REACH;
					},
					action: () => this.onTalkToWalt?.(),
				},
			],
			onAreaChange,
			onPromptChange,
		});
	}

	override onInitialize(): void {
		this.backgroundColor = ex.Color.fromHex("#79a44d");
		addTerrain(
			this,
			marketplaceTerrainAt,
			MARKETPLACE_COLUMNS,
			MARKETPLACE_ROWS,
			MARKETPLACE_MIN_COLUMN,
			MARKETPLACE_MIN_ROW,
		);
		addProps(this, marketplaceProps, marketplaceImages);
		this.train = new TrainController(findTrainRest(marketplaceProps), this);
		this.walt = new MarketplaceWalt(this);
		this.addPlayer();
	}

	override onActivate(
		context: ex.SceneActivationContext<SceneActivationData>,
	): void {
		super.onActivate(context);
		this.train?.reset(context.data?.trainArriving ?? false);
		this.autoWaltShownStage = null;
	}

	override onPreUpdate(engine: ex.Engine, _delta: number): void {
		// One wall-clock step for both the train and the walk.
		const step = this.frameClock.step();
		this.train?.update(step);
		if (!(this.train?.isParked() ?? true)) {
			this.player.graphics.visible = false;
			this.player.vel = ex.Vector.Zero;
			updateFarmerGraphics(this.player, { x: 0, y: 0 });
			// Keep the hub live while the local player rides the train.
			this.updateHub(step);
			return;
		}
		this.player.graphics.visible = true;
		const hasTrain = useGameStore.getState().activeFarm?.has_train ?? true;
		const stage = useNpcStore.getState().status?.stage;
		this.walt?.update(hasTrain, stage);

		if (
			!hasTrain &&
			(stage === "complete" || stage === "poker_won") &&
			this.autoWaltShownStage !== stage &&
			!this.paused
		) {
			this.autoWaltShownStage = stage;
			this.onTalkToWalt?.();
		}

		this.walkFrame(engine, step);
	}

	/** Plays the train's departure, resolving once it has left the screen. */
	async departTrain(): Promise<void> {
		if (!this.train?.canBoard()) return;
		await new Promise<void>((resolve) => this.train?.depart(resolve));
	}
}
