import * as ex from "excalibur";
import {
	type Dispatch,
	type MutableRefObject,
	type SetStateAction,
	useEffect,
	useRef,
} from "react";
import type { BankDesk } from "./BankScene";
import { BankScene } from "./BankScene";
import type { CasinoOverlay } from "./CasinoOverlays";
import { CasinoScene } from "./CasinoScene";
import { FarmMapScene } from "./FarmMapScene";
import type { FarmHudSnapshot } from "./farmHud";
import { LivestockMarketScene } from "./LivestockMarketScene";
import type { AnimalId } from "./livestockData";
import { MarketplaceScene } from "./MarketplaceScene";
import { FARM_TRAIN_ARRIVAL_SPAWN, MAP_HEIGHT, MAP_WIDTH } from "./mapData";
import type { MarketId } from "./marketData";
import { requestedStartArea } from "./testMode";
import { consumeTrainArrival, peekTrainArrival } from "./trainArrival";
import type { WorldArea, WorldSceneName } from "./WalkingScene";
import { ensureSceneResources, preloadWorldResources } from "./worldAssets";

interface WorldEngineOptions {
	canvasRef: MutableRefObject<HTMLCanvasElement | null>;
	engineRef: MutableRefObject<ex.Engine | null>;
	sceneRef: MutableRefObject<FarmMapScene | null>;
	marketSceneRef: MutableRefObject<MarketplaceScene | null>;
	casinoRef: MutableRefObject<CasinoScene | null>;
	livestockRef: MutableRefObject<LivestockMarketScene | null>;
	bankRef: MutableRefObject<BankScene | null>;
	target: string | undefined;
	isOwner: boolean;
	setTravelPrompt: (prompt: string | null) => void;
	setArea: (area: WorldArea) => void;
	setHud: Dispatch<SetStateAction<FarmHudSnapshot>>;
	setEngineReady: (ready: boolean) => void;
	setEngineError: (failed: boolean) => void;
	setMarket: (market: MarketId) => void;
}

interface SceneCallbacks {
	setMarketMessage: (message: string | null) => void;
	selectAnimal: (id: AnimalId | null) => void;
	setLivestockMessage: (message: string | null) => void;
	setBankDesk: (desk: BankDesk | null) => void;
	setCasinoOverlay: (overlay: CasinoOverlay | null) => void;
	setFishingOpen: (open: boolean) => void;
	openHouseMenu: () => void;
	openSign: () => void;
	openNpcTrade: () => void;
	openBrewery: () => void;
	openFarmTravelMenu: () => void;
	openMarketplaceTravelMenu: () => void;
	openSignTravel?: () => void;
	openMarketWalt?: () => void;
	openScriptedPoker?: () => void;
	/** Publishes the live engine for canvas overlays such as lighting. */
	onEngineChange?: (engine: ex.Engine | null) => void;
	openRealtor: () => void;
}

/** Builds the Excalibur engine and its scenes for the world route. */
export function useWorldEngine(
	options: WorldEngineOptions & SceneCallbacks,
): void {
	const optionsRef = useRef(options);
	optionsRef.current = options;

	const {
		canvasRef,
		engineRef,
		sceneRef,
		marketSceneRef,
		casinoRef,
		livestockRef,
		bankRef,
		target,
		isOwner,
	} = options;

	useEffect(() => {
		const canvas = canvasRef.current;
		if (!canvas || !target) return;

		let cancelled = false;
		optionsRef.current.setEngineReady(false);
		optionsRef.current.setEngineError(false);
		const engine = new ex.Engine({
			canvasElement: canvas,
			viewport: { width: MAP_WIDTH, height: MAP_HEIGHT },
			resolution: { width: MAP_WIDTH, height: MAP_HEIGHT },
			// Fill the browser instead of letterboxing the 3:2 map. Outdoor
			// scenes paint scenic land into the extra width; indoor rooms zoom
			// just enough to cover it (see `WalkingScene.applyViewport`).
			displayMode: ex.DisplayMode.FitContainerAndFill,
			pixelArt: true,
			suppressConsoleBootMessage: true,
			backgroundColor: ex.Color.fromHex("#79a44d"),
		});
		engineRef.current = engine;
		optionsRef.current.onEngineChange?.(engine);

		const scene = new FarmMapScene(
			target,
			isOwner,
			optionsRef.current.setTravelPrompt,
			optionsRef.current.setArea,
			() => {
				scene.setOverlayPaused(true);
				optionsRef.current.setFishingOpen(true);
			},
			() => optionsRef.current.openHouseMenu(),
			() => optionsRef.current.openNpcTrade(),
			() => {
				scene.setMenuPaused(true);
				optionsRef.current.openBrewery();
			},
			() => optionsRef.current.openSign(),
			() => optionsRef.current.openFarmTravelMenu(),
			() => optionsRef.current.openSignTravel?.(),
		);
		scene.onFarmUpdate = (snapshot) => {
			if (cancelled) return;
			optionsRef.current.setHud(snapshot);
		};
		sceneRef.current = scene;
		engine.addScene("farm-map", scene);

		const marketplace = new MarketplaceScene(
			optionsRef.current.setTravelPrompt,
			optionsRef.current.setArea,
			(id) => {
				marketplace.setPaused(true);
				optionsRef.current.setMarketMessage(null);
				optionsRef.current.setMarket(id);
			},
			() => optionsRef.current.openMarketplaceTravelMenu(),
			() => {
				marketplace.setPaused(true);
				optionsRef.current.openRealtor();
			},
			() => optionsRef.current.openMarketWalt?.(),
		);
		marketSceneRef.current = marketplace;
		engine.addScene("marketplace", marketplace);

		const livestockScene = new LivestockMarketScene(
			optionsRef.current.setTravelPrompt,
			optionsRef.current.setArea,
			(id) => {
				livestockScene.setPaused(true);
				optionsRef.current.selectAnimal(id);
				optionsRef.current.setLivestockMessage(null);
			},
		);
		livestockRef.current = livestockScene;
		engine.addScene("livestock-market", livestockScene);

		const bank = new BankScene(
			optionsRef.current.setTravelPrompt,
			optionsRef.current.setArea,
			(desk) => {
				bank.setPaused(true);
				optionsRef.current.setBankDesk(desk);
			},
		);
		bankRef.current = bank;
		engine.addScene("bank", bank);

		function openCasino(overlay: CasinoOverlay) {
			casino.setPaused(true);
			optionsRef.current.setCasinoOverlay(overlay);
		}
		const casino = new CasinoScene(
			optionsRef.current.setTravelPrompt,
			optionsRef.current.setArea,
			() => openCasino("blackjack"),
			() => openCasino("poker"),
			() => openCasino("roulette"),
			() => openCasino("slots"),
			() => optionsRef.current.openScriptedPoker?.(),
		);
		casinoRef.current = casino;
		engine.addScene("casino", casino);

		// Boot only the first scene's artwork: a farm visit does not wait for
		// the casino, and a deep-linked hub does not wait for the crops. The
		// remaining scenes warm up behind the first frame.
		const arrivingAt = peekTrainArrival();
		const startArea = isOwner ? requestedStartArea() : null;
		const bootScene: WorldSceneName =
			startArea ?? (arrivingAt === "marketplace" ? "marketplace" : "farm-map");

		void ensureSceneResources(bootScene).then(async () => {
			if (cancelled) return;
			await engine.start();
			if (cancelled) return;
			// The arrival flag is one-shot, so always drain it even when the
			// e2e `?area=` hook takes over the first scene.
			const arrival = consumeTrainArrival();
			if (startArea) {
				await engine.goToScene(startArea);
			} else if (arrival === "marketplace") {
				await engine.goToScene("marketplace", {
					sceneActivationData: { trainArriving: true },
				});
			} else if (arrival === "farm-map") {
				await engine.goToScene("farm-map", {
					sceneActivationData: {
						spawn: FARM_TRAIN_ARRIVAL_SPAWN,
						trainArriving: true,
					},
				});
			} else {
				await engine.goToScene("farm-map");
			}
			// The engine is live once the first scene is active. Do not wait
			// for the farm scene's HUD emit: a world that boots into a hub
			// never initializes that scene, and the readiness gate would
			// stay false forever.
			if (cancelled) return;
			optionsRef.current.setEngineReady(true);
			preloadWorldResources(bootScene);
		}).catch(() => {
			if (!cancelled) optionsRef.current.setEngineError(true);
		});

		return () => {
			cancelled = true;
			sceneRef.current = null;
			marketSceneRef.current = null;
			casinoRef.current = null;
			livestockRef.current = null;
			bankRef.current = null;
			engineRef.current = null;
			optionsRef.current.onEngineChange?.(null);
			engine.stop();
			engine.dispose();
		};
	}, [
		canvasRef,
		engineRef,
		sceneRef,
		marketSceneRef,
		casinoRef,
		livestockRef,
		bankRef,
		target,
		isOwner,
	]);
}
