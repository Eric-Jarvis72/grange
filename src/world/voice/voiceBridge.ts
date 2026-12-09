import type { HubPeer } from "../../../shared/types";

export type VoiceGetPeers = () => HubPeer[];

type EnterRoom = (room: string, getPeers: VoiceGetPeers) => void;

let enterHandler: EnterRoom | null = null;
let exitHandler: (() => void) | null = null;

/**
 * Connects the room channels to the voice controller without importing it.
 *
 * `hubClient` and `farmSocket` call these when a room joins or leaves; the
 * controller registers its handlers when the world's voice HUD module loads.
 * Keeping this bridge pure avoids a circular import through `socket.ts`.
 */
export function registerVoiceRoomHandlers(
	enter: EnterRoom,
	exit: () => void,
): void {
	enterHandler = enter;
	exitHandler = exit;
}

export function enterVoiceRoom(room: string, getPeers: VoiceGetPeers): void {
	enterHandler?.(room, getPeers);
}

export function exitVoiceRoom(): void {
	exitHandler?.();
}
