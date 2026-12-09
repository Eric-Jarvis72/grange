import type { Channel } from "phoenix";
import { type EmoteId, getEmote } from "../../shared/emotes";
import { useGameStore } from "../store";

export interface ActiveEmote {
	name: string;
	id: EmoteId;
	at: number;
}

/** How long a received emote stays listed for the renderer and e2e hooks. */
export const EMOTE_VISIBLE_MS = 5_000;

/** Which joined room a listener belongs to. Hubs win when both are open. */
export type EmoteSurface = "hub" | "farm";

const channels = new Map<EmoteSurface, { channel: Channel; ref: number }>();
const active = new Map<string, ActiveEmote>();
const expiryTimers = new Map<string, ReturnType<typeof setTimeout>>();
const listeners = new Set<(emotes: string[]) => void>();
let snapshot = "";

/** Validates a server `emote` push; malformed payloads are ignored. */
export function parseEmote(payload: unknown): ActiveEmote | null {
	if (!payload || typeof payload !== "object") return null;
	const { name, emote, at } = payload as {
		name?: unknown;
		emote?: unknown;
		at?: unknown;
	};
	if (typeof name !== "string" || name.length === 0) return null;
	if (typeof emote !== "string") return null;
	const def = getEmote(emote);
	if (!def) return null;
	return {
		name,
		id: def.id,
		at: typeof at === "number" ? at : Date.now(),
	};
}

/**
 * Listens for emotes on a joined room. A player in a hub still holds their own
 * farm channel, so the two surfaces are tracked separately instead of the last
 * join silently winning the emote route.
 */
export function attachEmotes(
	channel: Channel,
	surface: EmoteSurface = "farm",
): void {
	detachEmotes(surface);
	const ref = channel.on("emote", (payload: unknown) => receiveEmote(payload));
	channels.set(surface, { channel, ref });
}

/** Drops one surface, or every surface when called without an argument. */
export function detachEmotes(surface?: EmoteSurface): void {
	for (const key of surface ? [surface] : [...channels.keys()]) {
		const entry = channels.get(key);
		if (entry) entry.channel.off("emote", entry.ref);
		channels.delete(key);
	}
	if (channels.size > 0) return;
	clearActive();
	emit();
}

/** Sends the local player's emote; no-op outside a joined room. */
export function publishEmote(id: EmoteId): void {
	const target = channels.get("hub") ?? channels.get("farm");
	target?.channel.push("emote", { emote: id });
}

export function getActiveEmotes(): ActiveEmote[] {
	return Array.from(active.values());
}

export function getActiveEmote(name: string): ActiveEmote | null {
	return active.get(name) ?? null;
}

/** Notifies when the emote list changes, not on every movement update. */
export function subscribeEmotes(
	listener: (emotes: string[]) => void,
): () => void {
	listeners.add(listener);
	listener(currentList());
	return () => {
		listeners.delete(listener);
	};
}

/** Test hook: drops every active emote and its expiry timer. */
export function resetEmotes(): void {
	clearActive();
	emit();
}

function receiveEmote(payload: unknown): void {
	const emote = parseEmote(payload);
	if (!emote) return;
	if (emote.name === useGameStore.getState().username) return;
	active.set(emote.name, emote);
	scheduleExpiry(emote);
	emit();
}

function scheduleExpiry(emote: ActiveEmote): void {
	const existing = expiryTimers.get(emote.name);
	if (existing) clearTimeout(existing);
	const timer = setTimeout(() => {
		const current = active.get(emote.name);
		if (current && current.at === emote.at) {
			active.delete(emote.name);
			expiryTimers.delete(emote.name);
			emit();
		}
	}, EMOTE_VISIBLE_MS);
	expiryTimers.set(emote.name, timer);
}

function clearActive(): void {
	for (const timer of expiryTimers.values()) clearTimeout(timer);
	expiryTimers.clear();
	active.clear();
}

function currentList(): string[] {
	return Array.from(active.values())
		.map((emote) => `${emote.name}:${emote.id}`)
		.sort();
}

function emit(): void {
	const list = currentList();
	const key = list.join(",");
	if (key === snapshot) return;
	snapshot = key;
	for (const listener of listeners) listener(list);
}
