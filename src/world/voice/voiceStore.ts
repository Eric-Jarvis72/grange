import { create } from "zustand";
import type { VoicePeer } from "../../../shared/types";

export type VoiceStatus =
	| "off"
	| "requesting"
	| "live"
	| "unsupported"
	| "error";

interface VoiceStore {
	status: VoiceStatus;
	muted: boolean;
	transmitting: boolean;
	peers: VoicePeer[];
	connected: number;
	speaking: string[];
	error: string | null;
	setStatus: (status: VoiceStatus) => void;
	setMuted: (muted: boolean) => void;
	setTransmitting: (transmitting: boolean) => void;
	setPeers: (peers: VoicePeer[]) => void;
	setConnected: (connected: number) => void;
	setSpeaking: (speaking: string[]) => void;
	setError: (error: string | null) => void;
	reset: () => void;
}

const initial = {
	status: "off" as VoiceStatus,
	muted: false,
	transmitting: false,
	peers: [] as VoicePeer[],
	connected: 0,
	speaking: [] as string[],
	error: null as string | null,
};

export const useVoiceStore = create<VoiceStore>((set) => ({
	...initial,
	setStatus: (status) => set({ status }),
	setMuted: (muted) => set({ muted }),
	setTransmitting: (transmitting) => set({ transmitting }),
	setPeers: (peers) => set({ peers }),
	setConnected: (connected) => set({ connected }),
	setSpeaking: (speaking) => set({ speaking }),
	setError: (error) => set({ error }),
	reset: () => set(initial),
}));
