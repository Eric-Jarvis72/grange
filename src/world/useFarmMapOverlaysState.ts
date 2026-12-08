import { useCallback, useState } from "react";
import type { MutableRefObject } from "react";
import { useNavigate } from "react-router-dom";
import { useGameStore } from "../store";
import type { BankDesk, BankScene } from "./BankScene";
import type { CasinoOverlay } from "./CasinoOverlays";
import type { CasinoScene } from "./CasinoScene";
import type { FarmMapScene } from "./FarmMapScene";
import type { LivestockMarketScene } from "./LivestockMarketScene";
import type { MarketplaceScene } from "./MarketplaceScene";
import { emitStorylineAdvance, emitStorylineUnlockTrain } from "./npcSocket";
import { useNpcStore } from "./npcStore";
import { ensureSceneResources } from "./worldAssets";

interface OverlayRefs {
	sceneRef: MutableRefObject<FarmMapScene | null>;
	marketSceneRef: MutableRefObject<MarketplaceScene | null>;
	casinoRef: MutableRefObject<CasinoScene | null>;
	livestockRef: MutableRefObject<LivestockMarketScene | null>;
	bankRef: MutableRefObject<BankScene | null>;
	engineRef: MutableRefObject<import("excalibur").Engine | null>;
	target: string | undefined;
	closeMarket: () => void;
	livestock: {
		busy: boolean;
		select: (id: null) => void;
		setMessage: (msg: null) => void;
	};
	setFishingOpen: (open: boolean) => void;
}

export function useFarmMapOverlaysState(refs: OverlayRefs) {
	const navigate = useNavigate();
	const [bankDesk, setBankDesk] = useState<BankDesk | null>(null);
	const [casinoOverlay, setCasinoOverlay] = useState<CasinoOverlay | null>(
		null,
	);
	const [travelConfirmOpen, setTravelConfirmOpen] = useState(false);
	const [waltModalOpen, setWaltModalOpen] = useState(false);
	const [scriptedPokerOpen, setScriptedPokerOpen] = useState(false);

	const handleCloseMarket = useCallback(() => {
		refs.closeMarket();
		refs.marketSceneRef.current?.setPaused(false);
	}, [refs.closeMarket, refs.marketSceneRef]);

	const closeCasinoOverlay = useCallback(() => {
		refs.casinoRef.current?.setPaused(false);
		setCasinoOverlay(null);
	}, [refs.casinoRef]);

	const closeLivestockPurchase = useCallback(() => {
		if (refs.livestock.busy) return;
		refs.livestockRef.current?.setPaused(false);
		refs.livestock.select(null);
		refs.livestock.setMessage(null);
	}, [refs.livestock, refs.livestockRef]);

	const closeBank = useCallback(() => {
		refs.bankRef.current?.setPaused(false);
		setBankDesk(null);
	}, [refs.bankRef]);

	const closeFishing = useCallback(() => {
		refs.sceneRef.current?.setOverlayPaused(false);
		refs.setFishingOpen(false);
	}, [refs.sceneRef, refs.setFishingOpen]);

	const handleConfirmTravel = useCallback(async () => {
		setTravelConfirmOpen(false);
		refs.sceneRef.current?.setOverlayPaused(false);
		const username = useGameStore.getState().username;
		if (refs.target && refs.target !== username) {
			navigate("/world");
			return;
		}
		await ensureSceneResources("marketplace");
		refs.marketSceneRef.current?.setPaused(false);
		await refs.engineRef.current?.goToScene("marketplace");
	}, [
		refs.sceneRef,
		refs.marketSceneRef,
		refs.engineRef,
		refs.target,
		navigate,
	]);

	const handleCloseTravelConfirm = useCallback(() => {
		setTravelConfirmOpen(false);
		refs.sceneRef.current?.setOverlayPaused(false);
	}, [refs.sceneRef]);

	const handleAdvanceWalt = useCallback(() => {
		setWaltModalOpen(false);
		refs.marketSceneRef.current?.setPaused(false);
		if (refs.target) emitStorylineAdvance(refs.target, "casino_directed");
	}, [refs.marketSceneRef, refs.target]);

	const handleUnlockTrain = useCallback(() => {
		setWaltModalOpen(false);
		refs.marketSceneRef.current?.setPaused(false);
		const currentFarm = useGameStore.getState().activeFarm;
		if (currentFarm) {
			useGameStore.getState().setActiveFarm({
				...currentFarm,
				has_train: true,
			});
		}
		const currentNpc = useNpcStore.getState().status;
		if (currentNpc) {
			useNpcStore.getState().setStatus({
				...currentNpc,
				stage: "unlocked",
			});
		}
		if (refs.target) emitStorylineUnlockTrain(refs.target);
	}, [refs.marketSceneRef, refs.target]);

	const handleCloseWaltModal = useCallback(() => {
		setWaltModalOpen(false);
		refs.marketSceneRef.current?.setPaused(false);
	}, [refs.marketSceneRef]);

	const openSignTravel = useCallback(() => {
		refs.sceneRef.current?.setOverlayPaused(true);
		setTravelConfirmOpen(true);
	}, [refs.sceneRef]);

	const openMarketWalt = useCallback(() => {
		refs.marketSceneRef.current?.setPaused(true);
		setWaltModalOpen(true);
	}, [refs.marketSceneRef]);

	const openScriptedPoker = useCallback(() => {
		refs.casinoRef.current?.setPaused(true);
		setScriptedPokerOpen(true);
	}, [refs.casinoRef]);

	const closeScriptedPoker = useCallback(() => {
		refs.casinoRef.current?.setPaused(false);
		setScriptedPokerOpen(false);
	}, [refs.casinoRef]);

	const handleWinScriptedPoker = useCallback(() => {
		if (refs.target) emitStorylineAdvance(refs.target, "poker_won");
	}, [refs.target]);

	return {
		bankDesk,
		setBankDesk,
		casinoOverlay,
		setCasinoOverlay,
		travelConfirmOpen,
		waltModalOpen,
		scriptedPokerOpen,
		handleCloseMarket,
		closeCasinoOverlay,
		closeLivestockPurchase,
		closeBank,
		closeFishing,
		handleConfirmTravel,
		handleCloseTravelConfirm,
		handleAdvanceWalt,
		handleUnlockTrain,
		handleCloseWaltModal,
		openSignTravel,
		openMarketWalt,
		openScriptedPoker,
		closeScriptedPoker,
		handleWinScriptedPoker,
	};
}
