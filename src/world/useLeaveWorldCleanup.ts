import { useEffect } from "react";
import { closeEmoteWheel } from "../emotes/emoteStore";

export interface WorldCleanup {
	setPaused: (paused: boolean) => void;
	setInventoryOpen: (open: boolean) => void;
	setFishingOpen: (open: boolean) => void;
	closeHouseMenu: () => void;
}

/**
 * Leaving the world closes any open overlay so re-entry starts fresh.
 *
 * The callbacks are destructured so the effect keys off their stable
 * identities instead of a fresh options object every render.
 */
export function useLeaveWorldCleanup({
	setPaused,
	setInventoryOpen,
	setFishingOpen,
	closeHouseMenu,
}: WorldCleanup): void {
	useEffect(() => {
		return () => {
			setPaused(false);
			setInventoryOpen(false);
			setFishingOpen(false);
			closeHouseMenu();
			closeEmoteWheel();
		};
	}, [setPaused, setInventoryOpen, setFishingOpen, closeHouseMenu]);
}
