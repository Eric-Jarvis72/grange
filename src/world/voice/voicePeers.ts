import type { VoiceSignal } from "../../../shared/types";

/** One side of a pair must be polite; the smaller id yields collisions. */
export function isPolite(selfId: string, peerId: string): boolean {
	return selfId < peerId;
}

export interface VoicePeerOptions {
	id: string;
	/** One side must be polite; the other wins offer collisions. */
	polite: boolean;
	stream: MediaStream;
	iceServers: RTCIceServer[];
	sendSignal: (to: string, signal: VoiceSignal) => void;
	onStream: (stream: MediaStream) => void;
	onState?: (state: RTCPeerConnectionState) => void;
}

/**
 * One remote voice peer.
 *
 * Uses the WebRTC perfect-negotiation pattern so two peers that offer at the
 * same time converge instead of deadlocking. Offers are only created by the
 * controller; incoming offers create an answer on the same connection.
 */
export class VoicePeer {
	readonly id: string;
	readonly polite: boolean;
	private readonly pc: RTCPeerConnection;
	private readonly options: VoicePeerOptions;
	private makingOffer = false;
	private ignoreOffer = false;
	private remoteReady = false;
	private pending: RTCIceCandidateInit[] = [];

	constructor(options: VoicePeerOptions) {
		this.options = options;
		this.id = options.id;
		this.polite = options.polite;
		this.pc = new RTCPeerConnection({ iceServers: options.iceServers });

		for (const track of options.stream.getAudioTracks()) {
			this.pc.addTrack(track, options.stream);
		}

		this.pc.onicecandidate = (event) => {
			if (!event.candidate) return;
			options.sendSignal(this.id, {
				type: "ice",
				candidate: event.candidate.toJSON(),
			});
		};

		this.pc.ontrack = (event) => {
			const [stream] = event.streams;
			if (stream) options.onStream(stream);
		};

		this.pc.onconnectionstatechange = () => {
			options.onState?.(this.pc.connectionState);
		};
	}

	/** Creates and sends an offer; safe to call on both sides at once. */
	async negotiate(): Promise<void> {
		try {
			this.makingOffer = true;
			await this.pc.setLocalDescription(await this.pc.createOffer());
			this.sendDescription();
		} catch {
			// A closed or renegotiated peer is not an error worth surfacing.
		} finally {
			this.makingOffer = false;
		}
	}

	async handleSignal(signal: VoiceSignal): Promise<void> {
		if (signal.type === "ice") {
			if (!signal.candidate) return;
			if (!this.remoteReady) {
				this.pending.push(signal.candidate);
				return;
			}
			await this.addCandidate(signal.candidate);
			return;
		}

		if (signal.type === "offer") {
			const collision = this.makingOffer || this.pc.signalingState !== "stable";
			this.ignoreOffer = !this.polite && collision;
			if (this.ignoreOffer) return;

			await this.pc.setRemoteDescription({ type: "offer", sdp: signal.sdp });
			this.remoteReady = true;
			await this.flushCandidates();
			await this.pc.setLocalDescription(await this.pc.createAnswer());
			this.sendDescription();
			return;
		}

		if (this.pc.signalingState !== "have-local-offer") return;
		await this.pc.setRemoteDescription({ type: "answer", sdp: signal.sdp });
		this.remoteReady = true;
		await this.flushCandidates();
	}

	close(): void {
		this.pc.onicecandidate = null;
		this.pc.ontrack = null;
		this.pc.onconnectionstatechange = null;
		this.pc.close();
	}

	private sendDescription(): void {
		const description = this.pc.localDescription;
		if (!description?.sdp) return;
		const type = description.type === "offer" ? "offer" : "answer";
		this.options.sendSignal(this.id, { type, sdp: description.sdp });
	}

	private async addCandidate(candidate: RTCIceCandidateInit): Promise<void> {
		try {
			await this.pc.addIceCandidate(candidate);
		} catch {
			// Candidates that arrive for a discarded offer are harmless.
		}
	}

	private async flushCandidates(): Promise<void> {
		const pending = this.pending;
		this.pending = [];
		for (const candidate of pending) await this.addCandidate(candidate);
	}
}
