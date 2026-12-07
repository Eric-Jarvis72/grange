import { type Channel, Presence } from "phoenix";
import type {
	VoicePeer,
	VoiceSignal,
	VoiceSignalMessage,
} from "../../../shared/types";
import { reasonOf, socket } from "../../socket";

interface PresenceMeta {
	name?: unknown;
}

interface PresenceEntry {
	metas?: PresenceMeta[];
}

export interface VoiceChannelHandlers {
	onJoined: (id: string) => void;
	onPeers: (peers: VoicePeer[]) => void;
	onSignal: (message: VoiceSignalMessage) => void;
	onSpeaking: (message: {
		from: string;
		name?: string;
		active: boolean;
	}) => void;
	onError: (reason: string) => void;
}

/**
 * Owns the `voice:<room>` channel and its presence.
 *
 * The server only admits a player who is already present in the mirrored hub or
 * farm, so this module can trust that joining the voice channel means the room
 * join succeeded.
 */
export class VoiceChannel {
	private channel: Channel | null = null;
	private presence: Presence | null = null;
	private currentRoom: string | null = null;
	private id: string | null = null;

	constructor(private readonly handlers: VoiceChannelHandlers) {}

	get room(): string | null {
		return this.currentRoom;
	}

	get voiceId(): string | null {
		return this.id;
	}

	join(room: string): void {
		if (this.currentRoom === room && this.channel) return;
		this.leave();

		this.currentRoom = room;
		const channel = socket.channel(`voice:${room}`, {});
		this.channel = channel;

		channel.on("voiceSignal", (payload: unknown) => {
			if (this.channel !== channel) return;
			this.handlers.onSignal(payload as VoiceSignalMessage);
		});

		channel.on("voiceSpeaking", (payload: unknown) => {
			if (this.channel !== channel) return;
			const message = payload as {
				from?: unknown;
				name?: unknown;
				active?: unknown;
			};
			if (typeof message.from !== "string") return;
			if (typeof message.active !== "boolean") return;
			this.handlers.onSpeaking({
				from: message.from,
				name: typeof message.name === "string" ? message.name : undefined,
				active: message.active,
			});
		});

		channel
			.join()
			.receive("ok", (payload: unknown) => {
				if (this.channel !== channel) return;
				const { id } = payload as { id: string };
				this.id = id;
				this.handlers.onJoined(id);

				const presence = new Presence(channel);
				this.presence = presence;
				presence.onSync(() => {
					if (this.presence !== presence) return;
					this.handlers.onPeers(readVoicePeers(presence, id));
				});
			})
			.receive("error", (payload: unknown) => {
				if (this.channel !== channel) return;
				this.channel = null;
				this.currentRoom = null;
				this.id = null;
				this.handlers.onError(reasonOf(payload) ?? "voice unavailable");
			})
			.receive("timeout", () => {
				if (this.channel !== channel) return;
				this.channel = null;
				this.currentRoom = null;
				this.id = null;
				this.handlers.onError("voice timed out");
			});
	}

	leave(): void {
		this.presence = null;
		this.channel?.leave();
		this.channel = null;
		this.currentRoom = null;
		this.id = null;
	}

	signal(to: string, signal: VoiceSignal): void {
		this.channel?.push("signal", { to, signal });
	}

	speaking(active: boolean): void {
		this.channel?.push("speaking", { active });
	}
}

/** Extracts voice participants from a Phoenix Presence snapshot. */
function readVoicePeers(presence: Presence, selfId: string): VoicePeer[] {
	return presence
		.list((id: string, entry: PresenceEntry): VoicePeer | null => {
			if (id === selfId) return null;
			const name = entry?.metas?.[0]?.name;
			return typeof name === "string" ? { id, name } : null;
		})
		.filter((peer): peer is VoicePeer => peer !== null);
}
