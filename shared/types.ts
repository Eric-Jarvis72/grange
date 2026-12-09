import type { CropId } from "./crops";
import type { FarmTileState } from "./farm";
import type { DayPhase, WorldTime } from "./mechanics";

/** A registered account as sent over the wire (no password hash). */
export interface Player {
	name: string;
}

/** The shared, multiplayer areas of the hub world. Farms are not hubs. */
export type HubArea = "marketplace" | "casino";

/** Another player standing in the same hub area. */
export interface HubPeer {
	name: string;
	x: number;
	y: number;
}

/** One line of room-scoped player chat. Chat is ephemeral and never persisted. */
export interface ChatLine {
	/** Server-assigned from the socket session, never the payload. */
	author: string;
	text: string;
	/** Epoch ms, stamped by the server. */
	at: number;
}

/** One tile of a farm's field, as sent by the server. */
export interface FarmTile {
	x: number;
	y: number;
	state: FarmTileState;
	/** Encoded crop id, optionally suffixed with remaining harvests. */
	crop?: string;
	planted_at?: number | null;
	watered_at?: number | null;
	ready_at?: number | null;
}

export type GateDirection = "horizontal" | "vertical";

/** A gate post with a swinging leaf and a shared, persisted open state. */
export interface FenceGate {
	x: number;
	y: number;
	direction: GateDirection;
	open: boolean;
}

/** A sprinkler anchored at the top-left tile of the 2x2 block it waters. */
export interface FarmSprinkler {
	x: number;
	y: number;
}

export type BreweryStatusKind = "idle" | "brewing";

/** The owner's brewery batch state, sent with the farm view. */
export interface BreweryStatus {
	status: BreweryStatusKind;
	input_item: string | null;
	input_count: number;
	output_item: string | null;
	started_at: number | null;
	ready_at: number | null;
	last_output: string | null;
	last_output_at: number | null;
}

export type BreweryAction =
	| { kind: "insert"; item: string }
	| { kind: "remove" }
	| { kind: "start" };

/** The full field and barn inventory for one farm. */
export interface ActiveFarm {
	owner: string;
	tiles: FarmTile[];
	/** Legacy tomato count, derived from `barn.tomato`. */
	tomatoes: number;
	/** Produce held per produce item id (crop id), e.g. `{ tomato: 3 }`. */
	barn: Record<string, number>;
	livestock_goods?: Record<string, number>;
	/** Livestock owned by this farm, keyed by animal species. */
	animals: Record<string, number>;
	/** Individual animals placed on the map; `animals` counts only carried ones. */
	placed_animals?: Array<{
		id: number;
		facing_right?: boolean;
		produce_at?: number | null;
		species: "cow" | "hen" | "sheep" | "pig";
		x: number;
		y: number;
	}>;
	land_level?: number;
	/** Whether strangers may join this farm. */
	is_public: boolean;
	/** Whether visitors may farm, build fences/gates, and move props. */
	visitor_edit: boolean;
	sign_text: string;
	/** Whether this farm owns a train (unlocked via the introductory storyline). */
	has_train?: boolean;
	fences: Array<{ x: number; y: number }>;
	fence_count: number;
	gates: FenceGate[];
	gate_count: number;
	sprinklers: FarmSprinkler[];
	sprinkler_count: number;
	prop_overrides: Array<{
		index: number;
		asset: string;
		x: number;
		y: number;
		carried: boolean;
	}>;
	prop_inventory: Record<string, number>;
	/** Items stored in the barn's storage container. */
	storage: Record<string, number>;
	/** The owner's brewery batch state. */
	brewery?: BreweryStatus | null;
	/** The shared day/night clock snapshot, attached to every farm view. */
	time?: WorldTime;
	/** Convenience top-level mirrors of `time`, for simple UI checks. */
	cycle_time_ms?: number;
	day_phase?: DayPhase;
}

/** A farm-wide sleep vote prompt pushed while the clock is at night. */
export interface SleepVote {
	initiator: string;
	required: string[];
	accepted: string[];
	declined: string[];
}

export type SleepVoteResult = "accepted" | "declined" | "expired" | "skipped";

/** The outcome of a sleep vote, broadcast to everyone on the farm. */
export interface SleepVoteResultPayload {
	result: SleepVoteResult;
	initiator: string;
}

export type FarmPropAction =
	| { kind: "dig"; index: number }
	| { kind: "place"; asset: string; x: number; y: number };

/** Where the farmhand's starter quest stands. */
export type NpcStage =
	| "intro"
	| "tomatoes"
	| "supplies"
	| "complete"
	| "casino_directed"
	| "poker_won"
	| "unlocked";

/** The owner's farmhand quest progress, sent with the farm join reply. */
export interface NpcQuestStatus {
	stage: NpcStage;
	/** Crops handed in so far, each capped at the quest goal. */
	tomatoes: number;
	lettuce: number;
	wheat: number;
}

/** A deposit into or withdrawal from a farm's barn storage. */
export interface BarnAction {
	kind: "deposit" | "withdraw";
	item: string;
	count: number;
}

/** A visitor-safe request to open or close a gate. */
export interface FarmGateAction {
	kind: "toggle_gate";
	x: number;
	y: number;
}

/** A lightweight view of a farm for lobby listings. */
export interface FarmSummary {
	owner: string;
	tiles: number;
	planted: number;
	watered: number;
	ready: number;
	tomatoes: number;
	/** Whether the farm currently accepts visitors. */
	is_public: boolean;
	/** Whether the farm has unlocked the train. */
	has_train?: boolean;
}

/** A player's request to act on a tile of their own farm. */
export type FarmAction = {
	kind:
		| "till"
		| "plant"
		| "water"
		| "harvest"
		| "place_fence"
		| "remove_fence"
		| "place_gate"
		| "remove_gate"
		| "place_animal"
		| "remove_animal"
		| "place_sprinkler"
		| "remove_sprinkler";
	x: number;
	y: number;
	/** Seed crop to plant (kind === "plant"). */
	crop?: CropId;
	/** Species to place from the farm's unplaced-animal inventory. */
	animal?: "cow" | "hen" | "sheep" | "pig";
	/** Stable target for picking up an animal while it is moving. */
	animal_id?: number;
	/** Harvest tool in hand, so the server can enforce scythe-only crops. */
	tool?: "hand" | "scythe";
	/** Combo mutation multiplier carried on a harvest for the rare-seed roll. */
	comboMutationMultiplier?: number;
};

export interface ServerState {
	players: Player[];
	farms: FarmSummary[];
}

/** A per-tab participant in a WebRTC voice room. */
export interface VoicePeer {
	/** Server-generated per-tab id, distinct from the username. */
	id: string;
	name: string;
}

/** A WebRTC signaling payload relayed by the voice channel. */
export type VoiceSignal =
	| { type: "offer" | "answer"; sdp: string }
	| { type: "ice"; candidate: RTCIceCandidateInit | null };

/** A signal addressed to one voice peer; `from` is stamped by the server. */
export interface VoiceSignalMessage {
	from: string;
	to: string;
	signal: VoiceSignal;
}
