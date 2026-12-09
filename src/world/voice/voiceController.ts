import type {
	HubPeer,
	VoicePeer,
	VoiceSignal,
	VoiceSignalMessage,
} from "../../../shared/types";
import {
	attachRemoteAudio,
	detachRemoteAudio,
	setRemoteVolume,
} from "./voiceAudio";
import { registerVoiceRoomHandlers, type VoiceGetPeers } from "./voiceBridge";
import { VoiceChannel } from "./voiceChannel";
import { loadIceServers } from "./voiceIce";
import { getVoiceListener } from "./voiceListener";
import { isPolite, VoicePeer as PeerConnection } from "./voicePeers";
import { proximityGain } from "./voiceProximity";
import { useVoiceStore } from "./voiceStore";

const VOLUME_INTERVAL_MS = 150;
const PLAYERS = new Map<string, PeerConnection>();
const NAMES = new Map<string, string>();
const STATES = new Map<string, RTCPeerConnectionState>();
const SPEAKING = new Set<string>();

let enabled = false;
let muted = false;
let transmitting = false;
let starting = false;
let selfId: string | null = null;
let room: string | null = null;
let getPeers: VoiceGetPeers | null = null;
let stream: MediaStream | null = null;
let iceServers: RTCIceServer[] = [];
let volumeTimer: number | null = null;

const channel = new VoiceChannel({
	onJoined: (id) => {
		selfId = id;
	},
	onPeers: (peers) => syncPeers(peers),
	onSignal: (message) => void receiveSignal(message),
	onSpeaking: (message) => receiveSpeaking(message),
	onError: (reason) => {
		disableVoice();
		useVoiceStore.getState().setError(reason);
		useVoiceStore.getState().setStatus("error");
	},
});

registerVoiceRoomHandlers(handleEnterRoom, handleExitRoom);

/** Joins the voice room that mirrors the hub/farm the player just entered. */
export function enterVoiceRoom(next: string, peers: VoiceGetPeers): void {
	getPeers = peers;
	if (room === next) {
		if (enabled) connect();
		return;
	}
	room = next;
	if (enabled) connect();
}

/** Leaves a room without releasing the microphone (used when travelling). */
export function exitVoiceRoom(): void {
	room = null;
	getPeers = null;
	channel.leave();
	resetPeers();
}

/** Requests the microphone and joins the current room's voice channel. */
export async function enableVoice(): Promise<void> {
	if (enabled || starting) return;
	if (!supportsVoice()) {
		useVoiceStore.getState().setStatus("unsupported");
		return;
	}

	starting = true;
	useVoiceStore.getState().setStatus("requesting");
	useVoiceStore.getState().setError(null);

	try {
		const [media, ice] = await Promise.all([
			navigator.mediaDevices.getUserMedia({
				audio: {
					echoCancellation: true,
					noiseSuppression: true,
					autoGainControl: true,
				},
			}),
			loadIceServers(),
		]);
		stream = media;
		iceServers = ice;
		enabled = true;
		applyTrack();
		useVoiceStore.getState().setStatus("live");
		startVolumeTimer();
		connect();
	} catch (error) {
		useVoiceStore.getState().setError(describeError(error));
		useVoiceStore.getState().setStatus("error");
	} finally {
		starting = false;
	}
}

/** Releases the microphone, closes every peer, and resets the HUD. */
export function disableVoice(): void {
	if (enabled) channel.speaking(false);
	enabled = false;
	muted = false;
	transmitting = false;
	channel.leave();
	resetPeers();
	stopStream();
	stopVolumeTimer();
	useVoiceStore.getState().reset();
}

/** Removes the room binding as well; used when the world unmounts. */
export function shutdownVoice(): void {
	room = null;
	getPeers = null;
	disableVoice();
}

export function toggleVoiceMute(): void {
	if (!enabled) return;
	muted = !muted;
	applyTrack();
	broadcastSpeaking();
	useVoiceStore.getState().setMuted(muted);
}

/** Push-to-talk: only while the key is held does the mic transmit. */
export function setVoiceTransmitting(next: boolean): void {
	if (!enabled || transmitting === next) return;
	transmitting = next;
	applyTrack();
	broadcastSpeaking();
	useVoiceStore.getState().setTransmitting(transmitting);
}

function handleEnterRoom(next: string, peers: VoiceGetPeers): void {
	enterVoiceRoom(next, peers);
}

function handleExitRoom(): void {
	exitVoiceRoom();
}

function connect(): void {
	if (!room || !enabled || !stream) return;
	if (channel.room === room) return;
	resetPeers();
	channel.join(room);
}

function syncPeers(peers: VoicePeer[]): void {
	const seen = new Set(peers.map((peer) => peer.id));

	for (const peer of peers) {
		NAMES.set(peer.id, peer.name);
		if (!PLAYERS.has(peer.id) && stream) {
			const connection = makePeer(peer.id, stream);
			PLAYERS.set(peer.id, connection);
			void connection.negotiate();
		}
	}

	for (const [id, connection] of [...PLAYERS]) {
		if (seen.has(id)) continue;
		connection.close();
		PLAYERS.delete(id);
		NAMES.delete(id);
		STATES.delete(id);
		SPEAKING.delete(id);
		detachRemoteAudio(id);
	}

	useVoiceStore.getState().setPeers(peers);
	updateConnected();
	updateSpeaking();
	updateVolumes();
}

async function receiveSignal(message: VoiceSignalMessage): Promise<void> {
	if (!selfId || message.to !== selfId || !stream) return;
	let connection = PLAYERS.get(message.from);
	if (!connection) {
		connection = makePeer(message.from, stream);
		PLAYERS.set(message.from, connection);
	}
	await connection.handleSignal(message.signal);
}

function receiveSpeaking(message: {
	from: string;
	name?: string;
	active: boolean;
}): void {
	if (message.name) NAMES.set(message.from, message.name);
	if (message.active) SPEAKING.add(message.from);
	else SPEAKING.delete(message.from);
	updateSpeaking();
}

/** Tells the room whether this player's microphone is currently live. */
function broadcastSpeaking(): void {
	channel.speaking(enabled && !muted && transmitting);
}

function updateSpeaking(): void {
	const names = new Set<string>();
	for (const id of SPEAKING) {
		const name = NAMES.get(id);
		if (name) names.add(name);
	}
	useVoiceStore.getState().setSpeaking([...names].sort());
}

function makePeer(id: string, media: MediaStream): PeerConnection {
	return new PeerConnection({
		id,
		polite: isPolite(selfId ?? "", id),
		stream: media,
		iceServers,
		sendSignal: (to: string, signal: VoiceSignal) => channel.signal(to, signal),
		onStream: (remote) => attachRemoteAudio(id, remote),
		onState: (state) => {
			STATES.set(id, state);
			updateConnected();
		},
	});
}

function updateConnected(): void {
	let connected = 0;
	for (const state of STATES.values()) {
		if (state === "connected") connected += 1;
	}
	useVoiceStore.getState().setConnected(connected);
}

function resetPeers(): void {
	for (const [id, connection] of PLAYERS) {
		connection.close();
		detachRemoteAudio(id);
	}
	PLAYERS.clear();
	NAMES.clear();
	STATES.clear();
	SPEAKING.clear();
	selfId = null;
	useVoiceStore.getState().setPeers([]);
	useVoiceStore.getState().setConnected(0);
	useVoiceStore.getState().setSpeaking([]);
}

function applyTrack(): void {
	const on = enabled && !muted && transmitting;
	for (const track of stream?.getAudioTracks() ?? []) track.enabled = on;
}

function updateVolumes(): void {
	const listener = getVoiceListener();
	const positions = new Map(
		(getPeers?.() ?? []).map((peer) => [peer.name, peer]),
	);

	for (const [id, name] of NAMES) {
		const peer: HubPeer | undefined = positions.get(name);
		const gain =
			listener && peer
				? proximityGain(Math.hypot(peer.x - listener.x, peer.y - listener.y))
				: 1;
		setRemoteVolume(id, gain);
	}
}

function startVolumeTimer(): void {
	stopVolumeTimer();
	volumeTimer = window.setInterval(updateVolumes, VOLUME_INTERVAL_MS);
}

function stopVolumeTimer(): void {
	if (volumeTimer === null) return;
	window.clearInterval(volumeTimer);
	volumeTimer = null;
}

function stopStream(): void {
	for (const track of stream?.getTracks() ?? []) track.stop();
	stream = null;
}

function supportsVoice(): boolean {
	return (
		typeof navigator !== "undefined" &&
		typeof navigator.mediaDevices?.getUserMedia === "function" &&
		typeof RTCPeerConnection !== "undefined"
	);
}

function describeError(error: unknown): string {
	if (error instanceof DOMException && error.name === "NotAllowedError") {
		return "Microphone permission was denied.";
	}
	return "Could not start voice chat.";
}
