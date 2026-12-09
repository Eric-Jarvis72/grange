import type { Channel } from "phoenix";
import type { TableSnapshot } from "../../shared/casino";
import { reasonOf, socket } from "../socket";
import { economy } from "./EconomyManager";

export type TableGame = "blackjack" | "poker";

export interface TableAck {
	ok: boolean;
	error?: string;
}

let channel: Channel | null = null;
let currentGame: TableGame | null = null;
let snapshot: TableSnapshot | null = null;
// Bumped on every join/leave so a late join reply from a superseded mount
// (React StrictMode mounts effects twice in dev) cannot claim the channel.
let generation = 0;

const listeners = new Set<(value: TableSnapshot | null) => void>();

/** The latest table snapshot, or null when not seated. */
export function getTableSnapshot(): TableSnapshot | null {
	return snapshot;
}

/** Subscribes to snapshot changes; fires immediately with the current value. */
export function subscribeTable(
	listener: (value: TableSnapshot | null) => void,
): () => void {
	listeners.add(listener);
	listener(snapshot);
	return () => listeners.delete(listener);
}

function setSnapshot(next: TableSnapshot | null): void {
	snapshot = next;
	// The server owns the casino wallet, so mirror its balance into the HUD
	// without reporting a delta (which would double-count it server-side).
	if (next) economy.setBalance(next.balance);
	for (const listener of listeners) listener(snapshot);
}

/**
 * Joins a table channel, replacing any table already joined. The join reply
 * carries the viewer's snapshot; later `tableUpdate` pushes keep it current.
 */
export function joinTable(game: TableGame, cb?: (res: TableAck) => void): void {
	if (channel && currentGame === game) {
		cb?.({ ok: true });
		return;
	}

	leaveTable();
	const token = generation;
	const next = socket.channel(`table:${game}`, {});

	next.on("tableUpdate", (payload: unknown) => {
		if (token !== generation) return;
		const { snapshot: value } = payload as { snapshot: TableSnapshot };
		setSnapshot(value);
	});

	next
		.join()
		.receive("ok", (payload: unknown) => {
			if (token !== generation) {
				next.leave();
				return;
			}
			const { snapshot: value } = payload as { snapshot: TableSnapshot };
			channel = next;
			currentGame = game;
			setSnapshot(value);
			cb?.({ ok: true });
		})
		.receive("error", (payload: unknown) =>
			cb?.({ ok: false, error: reasonOf(payload) ?? "Could not join table" }),
		)
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}

/** Leaves the current table, freeing the seat. */
export function leaveTable(): void {
	generation += 1;
	const current = channel;
	channel = null;
	currentGame = null;
	setSnapshot(null);
	current?.leave();
}

/** Pushes a table action; the ack snapshot is applied immediately. */
export function emitTableAction(
	action: string,
	extra: Record<string, unknown> = {},
	cb?: (res: TableAck) => void,
): void {
	const current = channel;
	if (!current) {
		cb?.({ ok: false, error: "not at a table" });
		return;
	}

	current
		.push("action", { action, ...extra })
		.receive("ok", (payload: unknown) => {
			const value = (payload as { snapshot?: TableSnapshot } | null)?.snapshot;
			if (value) setSnapshot(value);
			cb?.({ ok: true });
		})
		.receive("error", (payload: unknown) =>
			cb?.({ ok: false, error: reasonOf(payload) ?? "Action rejected" }),
		)
		.receive("timeout", () => cb?.({ ok: false, error: "Timed out" }));
}
