import { type RefObject, useState } from "react";
import type { BankDesk, BankScene } from "./BankScene";
import type { CasinoOverlay } from "./CasinoOverlays";
import type { CasinoScene } from "./CasinoScene";
import type { FarmMapScene } from "./FarmMapScene";
import type { LivestockMarketScene } from "./LivestockMarketScene";
import type { MarketplaceScene } from "./MarketplaceScene";

export interface UseFarmOverlaysOptions {
	sceneRef: RefObject<FarmMapScene | null>;
	marketSceneRef: RefObject<MarketplaceScene | null>;
	casinoRef: RefObject<CasinoScene | null>;
	livestockRef: RefObject<LivestockMarketScene | null>;
	bankRef: RefObject<BankScene | null>;
	closeMarket: () => void;
	livestock: {
		busy: boolean;
		select: (pen: null) => void;
		setMessage: (msg: null) => void;
	};
}

/**
 * Coordinates modal overlays that pause an Excalibur scene while visible.
 */
export function useFarmOverlays(options: UseFarmOverlaysOptions) {
	const [casinoOverlay, setCasinoOverlay] = useState<CasinoOverlay | null>(
		null,
	);
	const [bankDesk, setBankDesk] = useState<BankDesk | null>(null);
	const [fishingOpen, setFishingOpen] = useState(false);

	const handleCloseMarket = () => {
		options.closeMarket();
		options.marketSceneRef.current?.setPaused(false);
	};

	const closeCasinoOverlay = () => {
		options.casinoRef.current?.setPaused(false);
		setCasinoOverlay(null);
	};

	const closeLivestockPurchase = () => {
		if (options.livestock.busy) return;
		options.livestockRef.current?.setPaused(false);
		options.livestock.select(null);
		options.livestock.setMessage(null);
	};

	const closeBank = () => {
		options.bankRef.current?.setPaused(false);
		setBankDesk(null);
	};

	const closeFishing = () => {
		options.sceneRef.current?.setOverlayPaused(false);
		setFishingOpen(false);
	};

	return {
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
	};
}
