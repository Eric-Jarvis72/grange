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
import { BankWindow } from "./BankWindow";
import { BreweryPanel } from "./BreweryPanel";
import { CasinoOverlays } from "./CasinoOverlays";
import type { CasinoScene } from "./CasinoScene";
import { ComboCounter } from "./ComboCounter";
import { subscribeEmotes } from "./emoteClient";
import { EmoteWheel } from "./EmoteWheel";
import type { FarmMapScene } from "./FarmMapScene";
import { FarmStatusHud } from "./FarmStatusHud";
import { FishingOverlay } from "./FishingOverlay";
import type { FarmHudSnapshot } from "./farmHud";
import "./farmMap.css";
import { HouseMenu } from "./HouseMenu";
import { useFarmOverlays } from "./useFarmOverlays";
import { useFarmPeers } from "./useFarmPeers";
import { useLeaveWorldCleanup } from "./useLeaveWorldCleanup";
import { LightingOverlay } from "./LightingOverlay";
import type { LivestockMarketScene } from "./LivestockMarketScene";
import { LivestockPurchaseOverlay } from "./LivestockPurchaseOverlay";
import type { MarketplaceScene } from "./MarketplaceScene";
import { MarketWindow } from "./MarketWindow";
import { MARKETS } from "./marketData";
import { RealtorPanel } from "./RealtorPanel";
import { NpcTradeWindow } from "./NpcTradeWindow";
import { TravelMenu } from "./TravelMenu";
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
import { useWorldTravel } from "./useWorldTravel";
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
	const [emotes, setEmotes] = useState<string[]>([]);
	const livestock = useLivestockPurchase(isOwner, username);
	const { select: selectAnimal, setMessage: setLivestockMessage } = livestock;
	const realtor = useRealtor(() => marketSceneRef.current?.setPaused(false));
	const brewery = useBrewery(target, () =>
		sceneRef.current?.setMenuPaused(false),
	);
	const {
		casinoOverlay,
		setCasinoOverlay,
		bankDesk,
		setBankDesk,
		fishingOpen,
		setFishingOpen,
		handleCloseMarket,
		closeCasinoOverlay,
		closeLivestockPurchase,
		closeBank,
		closeFishing,
	} = useFarmOverlays({
		sceneRef,
		marketSceneRef,
		casinoRef,
		livestockRef,
		bankRef,
		closeMarket,
		livestock,
	});
	const [engineReady, setEngineReady] = useState(false);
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
	const { openFarmTravelMenu, openMarketplaceTravelMenu } = useWorldTravel({
		target,
		username,
		sceneRef,
		marketRef: marketSceneRef,
		engineRef,
	});

	useEffect(() => subscribeEmotes(setEmotes), []);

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
		setMarket,
		setMarketMessage,
		selectAnimal,
		setLivestockMessage,
		setBankDesk,
		setCasinoOverlay,
		setFishingOpen,
		openHouseMenu,
		openNpcTrade: openNpc,
		openBrewery: brewery.openBrewery,
		openFarmTravelMenu,
		openMarketplaceTravelMenu,
		openRealtor: realtor.openRealtor,
		onEngineChange: setGameEngine,
	});

	useWelcomeNotice(target, isOwner, hud.message);

	useLeaveWorldCleanup({ setPaused, setInventoryOpen, setFishingOpen, closeHouseMenu });

	// The farm channel join is what sets `farm`; until it lands, an action would
	// be dropped by emitFarmAction, so the world isn't interactive yet.
	const worldReady =
		engineReady && farm !== null && (!isOwner || inventoryHydrated);

	// DOM windows that own the screen also own Enter, so chat stays closed.
	const chatEnabled = chatAvailable(
		market,
		casinoOverlay,
		bankDesk,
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
			data-hub-peers={hubPeers.join(",")}
			data-farm-peers={farmPeers.join(",")}
			data-emotes={emotes.join(",")}
			data-npc-stage={npcStatus?.stage ?? "none"}
			data-sprinklers={(farm?.sprinklers ?? [])
				.map((s) => `${s.x},${s.y}`)
				.join(";")}
		>
			<canvas
				ref={canvasRef}
				className="farm-map-canvas"
				aria-label={`${area} map. Use WASD or arrow keys to walk.`}
			/>
			<LightingOverlay
				engine={gameEngine}
				area={area}
				gameCanvasRef={canvasRef}
			/>
			{market && (
				<MarketWindow
					market={MARKETS[market]}
					controls={itemControls}
					message={marketMessage}
					onClose={handleCloseMarket}
				/>
			)}
			<RealtorPanel realtor={realtor} onClose={realtor.closeRealtor} />
			<BreweryPanel brewery={brewery} onClose={brewery.closeBrewery} />
			{livestock.pen && (
				<LivestockPurchaseOverlay
					pen={livestock.pen}
					owned={farm?.animals?.[livestock.pen.id] ?? 0}
					isOwner={isOwner}
					busy={livestock.busy}
					message={livestock.message}
					onBuy={livestock.buy}
					onClose={closeLivestockPurchase}
				/>
			)}
			{bankDesk && (
				<BankWindow desk={bankDesk} isOwner={isOwner} onClose={closeBank} />
			)}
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
			<WorldOverlays />
			{paused && <PauseMenu />}
			{houseOpen && isOwner && farm && (
				<HouseMenu owner={target ?? ""} farm={farm} onClose={closeHouseMenu} />
			)}
			{npcOpen && npcStatus && (
				<NpcTradeWindow
					status={npcStatus}
					barn={farm?.barn ?? {}}
					message={npcMessage}
					thanks={npcThanks}
					busy={npcBusy}
					onClose={closeNpc}
					onAcknowledge={acknowledgeIntro}
					onDismissThanks={dismissThanks}
					onSell={sellToNpc}
					onBuySeeds={buyNpcSeeds}
				/>
			)}
			<TravelMenu />
			<EmoteWheel />
			{fishingOpen && <FishingOverlay onClose={closeFishing} />}
			<CasinoOverlays open={casinoOverlay} onClose={closeCasinoOverlay} />
		</main>
	);
}
