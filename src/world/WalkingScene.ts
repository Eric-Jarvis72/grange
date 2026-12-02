import * as ex from "excalibur";
import type { EmoteId } from "../../shared/emotes";
import type { HubArea } from "../../shared/types";
import {
	clearLocalHandler,
	closeEmoteWheel,
	isEmoteWheelOpen,
	openEmoteWheel,
	setLocalHandler,
} from "../emotes/emoteStore";
import { isChatComposing } from "../chat/chatStore";
import {
	isInventoryBlockingInput,
	useInventoryStore,
} from "../inventory/inventoryStore";
import { useNotificationStore } from "../notifications/notificationStore";
import { useGameStore } from "../store";
import { BonkFx } from "./bonkFx";
import { depthForY } from "./depth";
import { publishEmote } from "./emoteClient";
import { clearEmote } from "./farmerEmoteState";
import { addFarmerGraphics, updateFarmerGraphics } from "./farmerSprite";
import { playFarmerEmote } from "./farmerEmotes";
import { FrameClock } from "./frameClock";
import {
	getHubPeers,
	joinHub,
	leaveHub,
	publishHubPosition,
} from "./hubClient";
import { HubPlayers } from "./hubPlayers";
import { InputManager } from "./InputManager";
import { MAX_INTERACTION_DISTANCE } from "./interaction";
import { MAP_HEIGHT, MAP_WIDTH } from "./mapData";
import { updateWalkingPlayer } from "./playerMovement";
import type { WalkObstacle } from "./walkCollisions";
import { cameraAxis } from "./viewport";
import { publishViewTransform } from "./viewTransform";
import { ensureSceneResources } from "./worldAssets";

export type WorldArea =
	| "Farm"
	| "Marketplace"
	| "Casino"
	| "Livestock Market"
	| "Bank";
export type WorldSceneName =
	| "farm-map"
	| "marketplace"
	| "casino"
	| "livestock-market"
	| "bank";

export interface SceneSpawn {
	x: number;
	y: number;
}

export interface SceneInteraction {
	position: ex.Vector;
	prompt: string;
	/** How close the player must stand for the prompt to show. Defaults to
	 * MAX_INTERACTION_DISTANCE; large objects may declare a wider reach. */
	radius?: number;
	/** Controls whether the prompt shows; omit to always allow. */
	canInteract?: () => boolean;
	/** Travel to another scene when pressed. Omit for an in-place action. */
	destination?: WorldSceneName;
	destinationSpawn?: SceneSpawn;
	/** When true, the destination's train plays its arrival animation. */
	trainArriving?: boolean;
	/** Runs after the interaction starts but before scene travel, e.g. to play
	 * the train's departure animation. */
	onTravel?: () => Promise<void>;
	/** Runs instead of scene travel when the interaction is triggered. */
	action?: () => void;
}

export interface SceneActivationData {
	spawn?: SceneSpawn;
	/** Set by a train trip so the arriving scene slides the train in. */
	trainArriving?: boolean;
}

interface WalkingSceneOptions {
	area: WorldArea;
	spawn: ex.Vector;
	interactions: SceneInteraction[];
	obstacles: WalkObstacle[];
	/** Shared hub areas show other players; leave unset for private scenes. */
	hubArea?: HubArea | null;
	onAreaChange: (area: WorldArea) => void;
	onPromptChange: (prompt: string | null) => void;
	/** Right edge of the walkable world; omit for the default map width. */
	worldWidth?: number;
	/** Top edge and bottom edge of the walkable world. */
	worldMinX?: number;
	worldHeight?: number;
	worldMinY?: number;
}

export abstract class WalkingScene extends ex.Scene<SceneActivationData> {
	protected player!: ex.Actor;
	protected inputManager?: InputManager;
	private activePrompt: string | null = null;
	private traveling = false;
	private paused = false;
	private hubPlayers?: HubPlayers;
	private localEmoteHandler: ((id: EmoteId) => void) | null = null;
	private bonkFx?: BonkFx;
	private readonly playerSpeed = 160;
	/** Wall-clock gameplay step; see `frameClock.ts`. */
	protected readonly frameClock = new FrameClock();

	/** A shovel click on another hub player is a cosmetic bonk. */
	private readonly handleHubClick = (evt: ex.PointerEvent): void => {
		if (
			this.paused ||
			this.traveling ||
			isInventoryBlockingInput() ||
			isChatComposing()
		)
			return;
		const inventory = useInventoryStore.getState();
		if (inventory.hotbar[inventory.selectedHotbar]?.itemId !== "shovel") return;
		const target = this.hubPlayers?.bonkAt(evt.worldPos.x, evt.worldPos.y);
		if (!target) return;
		this.bonkFx?.play(target.x, target.y - 40);
		this.camera.shake(3, 3, 140);
		useNotificationStore.getState().push("BONK!", "system");
	};

	constructor(private readonly options: WalkingSceneOptions) {
		super();
	}

	protected addPlayer(): void {
		this.player = new ex.Actor({
			pos: this.options.spawn.clone(),
			width: 32,
			height: 32,
			anchor: ex.vec(0.5, 1),
			z: depthForY(this.options.spawn.y),
		});
		addFarmerGraphics(this.player);
		this.add(this.player);
		if (this.options.hubArea) {
			const username = useGameStore.getState().username;
			this.hubPlayers = new HubPlayers(this, this.player, username || "Farmer");
			this.bonkFx = new BonkFx(this);
			this.input.pointers.primary.on("down", this.handleHubClick);
		}
		this.camera.pos = ex.vec(MAP_WIDTH / 2, MAP_HEIGHT / 2);
	}

	override onActivate(
		context: ex.SceneActivationContext<SceneActivationData>,
	): void {
		const spawn = context.data?.spawn;
		this.player.pos = spawn
			? ex.vec(spawn.x, spawn.y)
			: this.options.spawn.clone();
		this.inputManager = new InputManager();
		this.traveling = false;
		this.paused = false;
		this.frameClock.reset();
		this.registerEmoteHandler();
		this.options.onAreaChange(this.options.area);
		this.setPrompt(null);
		if (this.options.hubArea) {
			joinHub(this.options.hubArea);
			this.hubPlayers?.sync(getHubPeers());
			publishHubPosition(this.player.pos.x, this.player.pos.y);
		}
	}

	/** Freezes movement and input while a DOM overlay owns the screen. */
	setPaused(paused: boolean): void {
		if (this.paused === paused) return;
		this.paused = paused;
		if (paused) {
			this.inputManager?.destroy();
			this.inputManager = undefined;
			this.player.vel = ex.Vector.Zero;
			this.setPrompt(null);
		} else {
			this.inputManager = new InputManager();
		}
	}

	/** Syncs and eases remote avatars; subclasses may call it before returning. */
	protected updateHub(delta: number): void {
		this.hubPlayers?.sync(getHubPeers());
		this.hubPlayers?.update(delta);
	}

	override onPreUpdate(engine: ex.Engine, _delta: number): void {
		this.walkFrame(engine, this.frameClock.step());
	}

	/**
	 * Applies the scene's viewport defaults. Indoor and outdoor scenes keep
	 * the original 1:1 camera pacing so walking and train animations run at
	 * the same speed as before; any side gutter uses the scene's backdrop
	 * tone instead of the shared grass green.
	 */
	protected applyViewport(engine: ex.Engine): void {
		if (this.backgroundColor) engine.backgroundColor = this.backgroundColor;
		this.camera.zoom = 1;
	}

	/**
	 * Runs one walking frame with a wall-clock step. Split out so a subclass
	 * that also animates something (the marketplace train) can take a single
	 * step for the frame instead of advancing each concern separately.
	 */
	protected walkFrame(engine: ex.Engine, step: number): void {
		this.applyViewport(engine);
		publishViewTransform(engine, this.camera);
		// Other players keep moving while a DOM overlay pauses the local player.
		this.updateHub(step);
		this.bonkFx?.update(step);

		if (!this.inputManager || this.paused || isInventoryBlockingInput()) return;
		// Typing in chat freezes the walker without dropping the hub peers.
		if (isChatComposing()) {
			this.player.vel = ex.Vector.Zero;
			updateFarmerGraphics(this.player, { x: 0, y: 0 });
			return;
		}
		// Freeze the player while a travel animation (the train leaving) plays.
		if (this.traveling) {
			this.player.vel = ex.Vector.Zero;
			updateFarmerGraphics(this.player, { x: 0, y: 0 });
			return;
		}
		if (this.inputManager.consumePress("KeyT")) {
			if (isEmoteWheelOpen()) closeEmoteWheel();
			else openEmoteWheel();
			this.inputManager.clearHeld();
			this.player.vel = ex.Vector.Zero;
			updateFarmerGraphics(this.player, { x: 0, y: 0 });
			return;
		}
		if (isEmoteWheelOpen()) {
			this.player.vel = ex.Vector.Zero;
			updateFarmerGraphics(this.player, { x: 0, y: 0 });
			return;
		}
		const direction = this.inputManager.getMovementVector();
		updateWalkingPlayer(
			this.player,
			direction,
			this.playerSpeed,
			step,
			this.options.obstacles,
			this.options.worldWidth,
			this.options.worldHeight,
			this.options.worldMinX,
			this.options.worldMinY,
		);
		if (this.options.worldWidth) {
			const minX = this.options.worldMinX ?? 0;
			const minY = this.options.worldMinY ?? 0;
			const worldWidth = this.options.worldWidth;
			const worldHeight = this.options.worldHeight ?? MAP_HEIGHT;
			this.camera.pos = ex.vec(
				cameraAxis(this.player.pos.x, engine.halfDrawWidth, minX, worldWidth),
				cameraAxis(this.player.pos.y, engine.halfDrawHeight, minY, worldHeight),
			);
		}
		if (this.inputManager.wasPressed("KeyE", "Enter", "Space")) {
			clearEmote(this.player);
		}
		updateFarmerGraphics(this.player, direction);
		if (this.options.hubArea) {
			publishHubPosition(this.player.pos.x, this.player.pos.y);
		}

		const interaction = this.options.interactions.find(
			(candidate) =>
				(candidate.canInteract?.() ?? true) &&
				this.player.pos.distance(candidate.position) <=
					(candidate.radius ?? MAX_INTERACTION_DISTANCE),
		);
		this.setPrompt(interaction?.prompt ?? null);
		if (interaction && this.inputManager.consumePress("KeyE")) {
			this.setPrompt(null);
			if (interaction.action) {
				interaction.action();
				return;
			}
			if (!interaction.destination) return;
			this.traveling = true;
			void this.travelTo(engine, interaction);
		}
	}

	/** Plays any pre-travel animation, then hands off to the destination scene. */
	private async travelTo(
		engine: ex.Engine,
		interaction: SceneInteraction,
	): Promise<void> {
		if (!interaction.destination) {
			if (interaction.onTravel) await interaction.onTravel();
			return;
		}
		// Warm the destination while the departure animation plays, so a fast
		// player never lands in a scene whose art has not loaded yet.
		const assets = ensureSceneResources(interaction.destination);
		if (interaction.onTravel) await interaction.onTravel();
		await assets;
		await engine.goToScene(interaction.destination, {
			sceneActivationData: {
				spawn: interaction.destinationSpawn,
				trainArriving: interaction.trainArriving,
			},
		});
	}

	override onDeactivate(): void {
		this.player.vel = ex.Vector.Zero;
		if (this.localEmoteHandler) {
			clearLocalHandler(this.localEmoteHandler);
			this.localEmoteHandler = null;
		}
		this.inputManager?.destroy();
		this.inputManager = undefined;
		this.setPrompt(null);
		this.hubPlayers?.clear();
		this.bonkFx?.clear();
		if (this.options.hubArea) leaveHub();
	}

	private registerEmoteHandler(): void {
		const handler = (id: EmoteId) => {
			playFarmerEmote(this.player, id);
			publishEmote(id);
		};
		this.localEmoteHandler = handler;
		setLocalHandler(handler);
	}

	private setPrompt(prompt: string | null): void {
		if (prompt === this.activePrompt) return;
		this.activePrompt = prompt;
		this.options.onPromptChange(prompt);
	}
}
