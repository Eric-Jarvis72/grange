import { BankWindow } from "./BankWindow";
import { CasinoOverlays, type CasinoOverlay } from "./CasinoOverlays";
import { FishingOverlay } from "./FishingOverlay";
import { HouseMenu } from "./HouseMenu";
import { LivestockPurchaseOverlay } from "./LivestockPurchaseOverlay";
import { ButcherWindow } from "./ButcherWindow";
import { MarketWindow } from "./MarketWindow";
import { MARKETS, type MarketId } from "./marketData";
import { NpcTradeWindow } from "./NpcTradeWindow";
import { MarketplaceWaltModal } from "./MarketplaceWaltModal";
import { ScriptedPokerOverlay } from "./ScriptedPokerOverlay";
import { TravelConfirmationModal } from "./TravelConfirmationModal";
import { TravelMenu } from "./TravelMenu";
import type { BankDesk } from "./BankScene";
import type { LivestockPen } from "./livestockData";
import type { MarketItemId } from "./marketData";
import type { MarketItemControl } from "./MarketWindow";
import type { NpcCrop, NpcSeedOffer } from "./npcQuest";
import type { ActiveFarm, NpcQuestStatus } from "../../shared/types";

interface FarmMapOverlaysProps {
	market: MarketId | null;
	marketMessage: string | null;
	itemControls: Record<MarketItemId, MarketItemControl>;
	onCloseMarket: () => void;
	livestock: {
		pen?: LivestockPen;
		busy: boolean;
		message: string | null;
		buy: () => void;
	};
	onCloseLivestock: () => void;
	bankDesk: BankDesk | null;
	onCloseBank: () => void;
	houseOpen: boolean;
	isOwner: boolean;
	target: string | undefined;
	farm: ActiveFarm | null;
	onCloseHouse: () => void;
	npcOpen: boolean;
	npcStatus: NpcQuestStatus | null;
	npcMessage: string | null;
	npcThanks: NpcCrop | null;
	npcBusy: boolean;
	onCloseNpc: () => void;
	onAcknowledgeNpc: () => void;
	onDismissNpcThanks: () => void;
	onSellToNpc: (crop: NpcCrop) => void;
	onBuySeeds: (offer: NpcSeedOffer) => void;
	travelConfirmOpen: boolean;
	onConfirmTravel: () => void;
	onCloseTravelConfirm: () => void;
	waltModalOpen: boolean;
	onCloseWaltModal: () => void;
	onAdvanceWalt: () => void;
	onUnlockTrain: () => void;
	fishingOpen: boolean;
	onCloseFishing: () => void;
	casinoOverlay: CasinoOverlay | null;
	onCloseCasino: () => void;
	scriptedPokerOpen: boolean;
	onCloseScriptedPoker: () => void;
	onWinScriptedPoker: () => void;
}

export function FarmMapOverlays(props: FarmMapOverlaysProps) {
	return (
		<>
			{props.market === "butcher" && (
				<ButcherWindow
					farm={props.isOwner ? props.farm : null}
					onClose={props.onCloseMarket}
				/>
			)}
			{props.market && props.market !== "butcher" && (
				<MarketWindow
					market={MARKETS[props.market]}
					controls={props.itemControls}
					message={props.marketMessage}
					onClose={props.onCloseMarket}
				/>
			)}
			{props.livestock.pen && (
				<LivestockPurchaseOverlay
					pen={props.livestock.pen}
					owned={props.farm?.animals?.[props.livestock.pen.id] ?? 0}
					isOwner={props.isOwner}
					busy={props.livestock.busy}
					message={props.livestock.message}
					onBuy={props.livestock.buy}
					onClose={props.onCloseLivestock}
				/>
			)}
			{props.bankDesk && (
				<BankWindow
					desk={props.bankDesk}
					isOwner={props.isOwner}
					onClose={props.onCloseBank}
				/>
			)}
			{props.houseOpen && props.isOwner && props.farm && (
				<HouseMenu
					owner={props.target ?? ""}
					farm={props.farm}
					onClose={props.onCloseHouse}
				/>
			)}
			{props.npcOpen && props.npcStatus && (
				<NpcTradeWindow
					status={props.npcStatus}
					barn={props.farm?.barn ?? {}}
					message={props.npcMessage}
					thanks={props.npcThanks}
					busy={props.npcBusy}
					onClose={props.onCloseNpc}
					onAcknowledge={props.onAcknowledgeNpc}
					onDismissThanks={props.onDismissNpcThanks}
					onSell={props.onSellToNpc}
					onBuySeeds={props.onBuySeeds}
				/>
			)}
			<TravelMenu />
			{props.travelConfirmOpen && (
				<TravelConfirmationModal
					onConfirm={props.onConfirmTravel}
					onClose={props.onCloseTravelConfirm}
				/>
			)}
			{props.waltModalOpen && props.npcStatus && (
				<MarketplaceWaltModal
					stage={props.npcStatus.stage}
					onClose={props.onCloseWaltModal}
					onAdvance={props.onAdvanceWalt}
					onUnlockTrain={props.onUnlockTrain}
				/>
			)}
			{props.fishingOpen && <FishingOverlay onClose={props.onCloseFishing} />}
			<CasinoOverlays
				open={props.casinoOverlay}
				onClose={props.onCloseCasino}
			/>
			{props.scriptedPokerOpen && (
				<ScriptedPokerOverlay
					onClose={props.onCloseScriptedPoker}
					onWin={props.onWinScriptedPoker}
				/>
			)}
		</>
	);
}
