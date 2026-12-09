import type * as ex from "excalibur";
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { chatAvailable } from "../chat/chatAvailability";
import { useChatRoom } from "../chat/useChatRoom";
import { Hud } from "../inventory/Hud";
import { InventoryPanel } from "../inventory/InventoryPanel";
import { farmToolForItem } from "../inventory/items";
import { PauseMenu } from "../pause/PauseMenu";
import { usePauseStore } from "../pause/pauseStore";
import { useGameStore } from "../store";
import "../inventory/inventory.css";
import { useInventoryStore } from "../inventory/inventoryStore";
import { useInventoryKeys } from "../inventory/useInventoryKeys";
import { useInventoryPersistence } from "../inventory/useInventoryPersistence";
import type { BankScene } from "./BankScene";
import { BreweryPanel } from "./BreweryPanel";
import type { CasinoScene } from "./CasinoScene";
import { ComboCounter } from "./ComboCounter";
import { subscribeEmotes } from "./emoteClient";
import { EmoteWheel } from "./EmoteWheel";
import type { FarmMapScene } from "./FarmMapScene";
import { FarmStatusHud } from "./FarmStatusHud";
import type { FarmHudSnapshot } from "./farmHud";
import "./farmMap.css";
import { useFarmSign } from "./FarmSign";
import { useFarmPeers } from "./useFarmPeers";
import { useLeaveWorldCleanup } from "./useLeaveWorldCleanup";
import { LightingOverlay } from "./LightingOverlay";
import type { LivestockMarketScene } from "./LivestockMarketScene";
import type { MarketplaceScene } from "./MarketplaceScene";
import { FarmMapOverlays } from "./FarmMapOverlays";
import { useFarmMapOverlaysState } from "./useFarmMapOverlaysState";
import { RealtorPanel } from "./RealtorPanel";
import { useBarnReconcile } from "./useBarnReconcile";
import { useBrewery } from "./useBrewery";
import { useFarmMarket } from "./useFarmMarket";
import {
	useFarmItemNotices,
	useFarmObjectInventory,
} from "./useFarmObjectInventory";
import { useHouseMenu } from "./useHouseMenu";
import { useLivestockPurchase } from "./useLivestockPurchase";
import { useNpcTrade } from "./useNpcTrade";
import { useRealtor } from "./useRealtor";
import { useFarmVisit } from "./useFarmVisit";
import { useWelcomeNotice } from "./useWelcomeNotice";
import { useWorldEngine } from "./useWorldEngine";
import { FarmCanvas } from "./FarmLoading";
import { useWorldTravel } from "./useWorldTravel";
import { useWorldTelemetry } from "./worldTelemetry";
import type { WorldArea } from "./WalkingScene";
import { WorldOverlays } from "./WorldOverlays";

export default function FarmMap() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const engineRef = useRef<ex.Engine | null>(null);
	const [gameEngine, setGameEngine] = useState<ex.Engine | null>(null);
	useInventoryKeys();
	const sceneRef = useRef<FarmMapScene | null>(null);
	const marketSceneRef = useRef<MarketplaceScene | null>(null);
	const casinoRef = useRef<CasinoScene | null>(null);
	const livestockRef = useRef<LivestockMarketScene | null>(null);
	const bankRef = useRef<BankScene | null>(null);
	const username = useGameStore((s) => s.username);
	const farm = useGameStore((s) => s.activeFarm);
	const selectedHotbar = useInventoryStore((s) => s.selectedHotbar);
	const hotbar = useInventoryStore((s) => s.hotbar);
	const heldItem = hotbar[selectedHotbar]?.itemId ?? null;
	const heldTool = farmToolForItem(heldItem);
	const setInventoryOpen = useInventoryStore((s) => s.setInventoryOpen);
	const inventoryHydrated = useInventoryStore((s) => s.inventoryHydrated);
	const paused = usePauseStore((s) => s.paused);
	const setPaused = usePauseStore((s) => s.setPaused);
	const { owner } = useParams<{ owner?: string }>();
	const navigate = useNavigate();
	const [hud, setHud] = useState<FarmHudSnapshot>({
		tomatoes: 0,
		message: "Hoe: click or drag on grass to till.",
		hovered: null,
		player: { x: 0, y: 0 },
	});

	const target = owner ?? username;
	const isOwner = target === username;
	const [area, setArea] = useState<WorldArea>("Farm");
	useChatRoom(area);
	useFarmVisit(target, area, navigate);
	const {
		market,
		marketMessage,
		setMarket,
		setMarketMessage,
		closeMarket,
		itemControls,
	} = useFarmMarket(target, isOwner);

	// Selecting a hotbar slot drives the farm hint (the hotbar is the single
	// tool selector). The action itself reads the held item directly.
	useEffect(() => {
		sceneRef.current?.setHeldTool(heldTool);
	}, [heldTool]);

	// Tell the scene an active slot changed so the combo tracker can grant its
	// one-time chaining grace on the next different action.
	// biome-ignore lint/correctness/useExhaustiveDependencies: fires on slot change by design
	useEffect(() => {
		sceneRef.current?.noteHotbarSwap();
	}, [selectedHotbar]);

	useFarmItemNotices(heldItem);

	useFarmObjectInventory(farm, isOwner);

	// Keep the local inventory's produce in sync with the authoritative barn.
	useBarnReconcile(farm?.barn ?? null, isOwner);

	// Persist the signed-in account's layout after any local inventory change.
	// The visited farm may belong to someone else; the save is scoped by session.
	useInventoryPersistence(inventoryHydrated, username);

	const [travelPrompt, setTravelPrompt] = useState<string | null>(null);
	const { hubPeers, farmPeers } = useFarmPeers();
	const livestock = useLivestockPurchase(isOwner, username);
	const { select: selectAnimal, setMessage: setLivestockMessage } = livestock;
	const realtor = useRealtor(() => marketSceneRef.current?.setPaused(false));
	const brewery = useBrewery(target, () =>
		sceneRef.current?.setMenuPaused(false),
	);
	const [fishingOpen, setFishingOpen] = useState(false);
	const [emotes, setEmotes] = useState<string[]>([]);
	const [engineReady, setEngineReady] = useState(false);
	const [engineError, setEngineError] = useState(false);
	const sign = useFarmSign(sceneRef, target);
	const { houseOpen, openHouseMenu, closeHouseMenu } = useHouseMenu(sceneRef);
	const {
		status: npcStatus,
		npcOpen,
		npcMessage,
		npcThanks,
		npcBusy,
		openNpc,
		closeNpc,
		acknowledgeIntro,
		dismissThanks,
		sell: sellToNpc,
		buySeeds: buyNpcSeeds,
	} = useNpcTrade(sceneRef, target, isOwner);
	const npcStage = npcStatus?.stage ?? "none";
	const telemetry = useWorldTelemetry({ hubPeers, farmPeers, npcStage, farm });
	const { openFarmTravelMenu, openMarketplaceTravelMenu } = useWorldTravel({
		target,
		username,
		sceneRef,
		marketRef: marketSceneRef,
		engineRef,
	});

	const overlays = useFarmMapOverlaysState({
		sceneRef,
		marketSceneRef,
		casinoRef,
		livestockRef,
		bankRef,
		target,
		closeMarket,
		livestock,
		setFishingOpen,
		engineRef,
	});
	useWorldEngine({
		canvasRef,
		engineRef,
		sceneRef,
		marketSceneRef,
		casinoRef,
		livestockRef,
		bankRef,
		target,
		isOwner,
		setTravelPrompt,
		setArea,
		setHud,
		setEngineReady,
		setEngineError,
		setMarket,
		setMarketMessage,
		selectAnimal,
		setLivestockMessage,
		setBankDesk: overlays.setBankDesk,
		setCasinoOverlay: overlays.setCasinoOverlay,
		setFishingOpen,
		openHouseMenu,
		openSign: sign.open,
		openNpcTrade: openNpc,
		openBrewery: brewery.openBrewery,
		openFarmTravelMenu,
		openMarketplaceTravelMenu,
		openSignTravel: overlays.openSignTravel,
		openMarketWalt: overlays.openMarketWalt,
		openScriptedPoker: overlays.openScriptedPoker,
		openRealtor: realtor.openRealtor,
		onEngineChange: setGameEngine,
	});

	useEffect(() => subscribeEmotes(setEmotes), []);

	useWelcomeNotice(target, isOwner, hud.message);

	// Leaving the world closes any open overlay so re-entry starts fresh.
	useLeaveWorldCleanup({
		setPaused,
		setInventoryOpen,
		setFishingOpen,
		closeHouseMenu,
	});

	// The farm channel join is what sets `farm`; until it lands, an action would
	// be dropped by emitFarmAction, so the world isn't interactive yet.
	const worldReady =
		engineReady && farm !== null && (!isOwner || inventoryHydrated);

	// DOM windows that own the screen also own Enter, so chat stays closed.
	const chatEnabled = chatAvailable(
		market,
		overlays.casinoOverlay,
		overlays.bankDesk,
		livestock.pen,
		fishingOpen,
		houseOpen,
		npcOpen,
		realtor.realtorOpen,
		brewery.breweryOpen,
	);

	return (
		<main
			className="farm-map-page"
			data-world-ready={worldReady ? "true" : "false"}
			data-player-x={Math.round(hud.player.x)}
			data-player-y={Math.round(hud.player.y)}
			{...telemetry.attrs}
			data-emotes={emotes.join(",")}
		>
			<FarmCanvas
				canvasRef={canvasRef}
				area={area}
				ready={worldReady}
				failed={engineError}
			/>
			<LightingOverlay
				engine={gameEngine}
				area={area}
				gameCanvasRef={canvasRef}
			/>
			<RealtorPanel realtor={realtor} onClose={realtor.closeRealtor} />
			<BreweryPanel brewery={brewery} onClose={brewery.closeBrewery} />
			{travelPrompt && (
				<div
					className={`farm-map-travel-prompt${travelPrompt.includes("closed") ? " farm-map-travel-prompt-closed" : ""}`}
					data-testid="travel-prompt"
				>
					{travelPrompt}
				</div>
			)}
			{area === "Farm" && <FarmStatusHud hud={hud} />}
			{!market && !realtor.realtorOpen && (!isOwner || inventoryHydrated) && (
				<Hud
					tiles={farm?.tiles.length ?? 0}
					hovered={hud.hovered}
					chatEnabled={chatEnabled}
				/>
			)}
			<ComboCounter />
			<InventoryPanel />
			<WorldOverlays farm={farm} sign={sign} isOwner={isOwner} />
			{paused && <PauseMenu />}
			<FarmMapOverlays
				market={market}
				marketMessage={marketMessage}
				itemControls={itemControls}
				onCloseMarket={overlays.handleCloseMarket}
				livestock={livestock}
				onCloseLivestock={overlays.closeLivestockPurchase}
				bankDesk={overlays.bankDesk}
				onCloseBank={overlays.closeBank}
				houseOpen={houseOpen}
				isOwner={isOwner}
				target={target}
				farm={farm}
				onCloseHouse={closeHouseMenu}
				npcOpen={npcOpen}
				npcStatus={npcStatus}
				npcMessage={npcMessage}
				npcThanks={npcThanks}
				npcBusy={npcBusy}
				onCloseNpc={closeNpc}
				onAcknowledgeNpc={acknowledgeIntro}
				onDismissNpcThanks={dismissThanks}
				onSellToNpc={sellToNpc}
				onBuySeeds={buyNpcSeeds}
				travelConfirmOpen={overlays.travelConfirmOpen}
				onConfirmTravel={overlays.handleConfirmTravel}
				onCloseTravelConfirm={overlays.handleCloseTravelConfirm}
				waltModalOpen={overlays.waltModalOpen}
				onCloseWaltModal={overlays.handleCloseWaltModal}
				onAdvanceWalt={overlays.handleAdvanceWalt}
				onUnlockTrain={overlays.handleUnlockTrain}
				fishingOpen={fishingOpen}
				onCloseFishing={overlays.closeFishing}
				casinoOverlay={overlays.casinoOverlay}
				onCloseCasino={overlays.closeCasinoOverlay}
				scriptedPokerOpen={overlays.scriptedPokerOpen}
				onCloseScriptedPoker={overlays.closeScriptedPoker}
				onWinScriptedPoker={overlays.handleWinScriptedPoker}
			/>
			<EmoteWheel />
		</main>
	);
}
