import { useEffect, useRef, useState } from "react";
import { useGameStore } from "../store";
import { economy } from "./EconomyManager";
import type { BankDesk } from "./BankScene";
import { LAND_PRICES } from "./mapData";
import { useEconomyBalance } from "./useEconomy";
import "./bank.css";

interface Props {
	desk: BankDesk;
	isOwner: boolean;
	onClose: () => void;
}

interface BankTier {
	min_balance: number;
	rate: number;
}
interface BankInfo {
	ok: boolean;
	error?: string;
	balance?: number;
	bank_balance?: number;
	interest_rate?: number;
	next_tier?: BankTier | null;
	land_level?: number;
}

export function BankWindow({ desk, isOwner, onClose }: Props) {
	const wallet = useEconomyBalance();
	const landLevel = useGameStore((state) => state.activeFarm?.land_level ?? 0);
	const [savings, setSavings] = useState(0);
	const [interest, setInterest] = useState(0);
	const [nextTier, setNextTier] = useState<BankTier | null>(null);
	const [amount, setAmount] = useState("10");
	const [message, setMessage] = useState<string | null>(null);
	const [busy, setBusy] = useState(false);
	// Read the in-flight flag through a ref: the window-level key listener is
	// a passive effect, so a key pressed right after a transaction settles can
	// still run the previous render's closure (with `busy` true) and get
	// swallowed. Refs are written during render, so they never lag the DOM.
	const busyRef = useRef(busy);
	busyRef.current = busy;
	const price = LAND_PRICES[landLevel];

	function applyInfo(data: BankInfo) {
		if (data.interest_rate !== undefined) setInterest(data.interest_rate);
		if (data.next_tier !== undefined) setNextTier(data.next_tier);
	}

	useEffect(() => {
		void fetch("/api/bank/balance", { credentials: "same-origin" })
			.then((response) => response.json())
			.then((data: BankInfo) => {
				if (data.ok && data.bank_balance !== undefined)
					setSavings(data.bank_balance);
				if (data.interest_rate !== undefined) setInterest(data.interest_rate);
				if (data.next_tier !== undefined) setNextTier(data.next_tier);
			})
			.catch(() => setMessage("Could not reach the bank."));
	}, []);

	useEffect(() => {
		function onKey(event: KeyboardEvent) {
			if (event.code !== "Escape" || busyRef.current) return;
			event.preventDefault();
			event.stopImmediatePropagation();
			onClose();
		}
		window.addEventListener("keydown", onKey, true);
		return () => window.removeEventListener("keydown", onKey, true);
	}, [onClose]);

	async function submit(kind: "deposit" | "withdraw" | "land") {
		if (busy || !isOwner) return;
		const value = Number(amount);
		if (kind !== "land" && (!Number.isSafeInteger(value) || value <= 0)) {
			setMessage("Enter a positive whole amount.");
			return;
		}
		setBusy(true);
		setMessage(null);
		try {
			const response = await fetch(
				kind === "land" ? "/api/land/buy" : "/api/bank/transfer",
				{
					method: "POST",
					credentials: "same-origin",
					headers: { "Content-Type": "application/json" },
					body: JSON.stringify(
						kind === "land" ? {} : { direction: kind, amount: value },
					),
				},
			);
			const result = (await response.json()) as BankInfo;
			if (!response.ok || !result.ok || result.balance === undefined) {
				setMessage(result.error ?? "Transaction failed.");
				return;
			}
			economy.setBalance(result.balance);
			if (result.bank_balance !== undefined) setSavings(result.bank_balance);
			applyInfo(result);
			if (result.land_level !== undefined) {
				const state = useGameStore.getState();
				if (state.activeFarm)
					state.setActiveFarm({
						...state.activeFarm,
						land_level: result.land_level,
					});
			}
			setMessage(
				kind === "land"
					? "New farmland unlocked! Return to your farm to use it."
					: kind === "deposit"
						? "Deposit complete."
						: "Withdrawal complete.",
			);
		} catch {
			setMessage("Could not reach the bank.");
		} finally {
			setBusy(false);
		}
	}

	return (
		<div className="bank-overlay">
			<div
				className="bank-window"
				role="dialog"
				aria-modal="true"
				aria-label={desk === "mayor" ? "Talk to mayor" : "Talk to bank teller"}
			>
				<button
					type="button"
					className="bank-close"
					onClick={onClose}
					disabled={busy}
				>
					×
				</button>
				<img src={`/assets/marketplace/bank/${desk}.webp`} alt="" />
				<h2>{desk === "mayor" ? "Mayor · Land Office" : "Bank Teller"}</h2>
				<p>
					Wallet: ${wallet}
					{desk === "teller" && ` · Savings: $${savings}`}
				</p>
				{desk === "teller" && (
					<p className="bank-interest">
						Earning {interest}% daily
						{nextTier
							? ` · $${nextTier.min_balance}+ earns ${nextTier.rate}%`
							: " · top rate reached"}
					</p>
				)}
				{desk === "teller" ? (
					<>
						<label htmlFor="bank-amount">Amount</label>
						<input
							id="bank-amount"
							type="number"
							min="1"
							step="1"
							value={amount}
							onChange={(event) => setAmount(event.target.value)}
						/>
						<div className="bank-actions">
							<button
								type="button"
								disabled={busy || !isOwner}
								onClick={() => void submit("deposit")}
							>
								Deposit
							</button>
							<button
								type="button"
								disabled={busy || !isOwner}
								onClick={() => void submit("withdraw")}
							>
								Withdraw
							</button>
						</div>
					</>
				) : (
					<>
						<p>
							{price === undefined
								? "You own all available parcels."
								: `Next parcel: $${price} · ${landLevel + 1} of ${LAND_PRICES.length}`}
						</p>
						<p>
							Each purchase expands the farm outward. The last parcel reaches
							the full map border.
						</p>
						<button
							type="button"
							disabled={
								busy || !isOwner || price === undefined || wallet < price
							}
							onClick={() => void submit("land")}
						>
							Buy land
						</button>
					</>
				)}
				{!isOwner && <p>Only the farm owner can make transactions.</p>}
				{message && <p role="status">{message}</p>}
			</div>
		</div>
	);
}
