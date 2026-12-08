import * as ex from "excalibur";
import type { NpcStage } from "../../shared/types";
import { FARM_NPC_HEIGHT, FARM_NPC_WIDTH } from "./farmNpc";
import { FARM_NPC_NAME } from "./farmNpcPosition";
import { createNameLabel } from "./nameLabel";

export const WALT_MARKET_SPAWN = { x: 890, y: 620 } as const;
export const WALT_CASINO_EXIT = { x: 920, y: 390 } as const;
export const WALT_REACH = 85;

export function shouldShowMarketWalt(
	hasTrain: boolean,
	stage?: NpcStage,
): boolean {
	if (hasTrain) return false;
	return (
		stage === "complete" || stage === "casino_directed" || stage === "poker_won"
	);
}

export function marketWaltPosition(stage?: NpcStage): { x: number; y: number } {
	return stage === "poker_won" ? WALT_CASINO_EXIT : WALT_MARKET_SPAWN;
}

export class MarketplaceWalt {
	readonly actor: ex.Actor;
	readonly label: ex.Actor;

	constructor(scene: ex.Scene) {
		this.actor = new ex.Actor({
			pos: ex.vec(WALT_MARKET_SPAWN.x, WALT_MARKET_SPAWN.y),
			width: FARM_NPC_WIDTH,
			height: FARM_NPC_HEIGHT,
			anchor: ex.vec(0.5, 1),
			z: 100 + Math.floor(WALT_MARKET_SPAWN.y),
		});
		this.actor.graphics.use(
			new ex.Rectangle({
				width: FARM_NPC_WIDTH,
				height: FARM_NPC_HEIGHT,
				color: ex.Color.fromHex("#8a5a34"),
				strokeColor: ex.Color.fromHex("#2b1709"),
				lineWidth: 4,
			}),
		);
		this.actor.graphics.visible = false;

		this.label = createNameLabel(FARM_NPC_NAME, "#ffd76e");
		this.label.graphics.visible = false;

		scene.add(this.actor);
		scene.add(this.label);
	}

	update(hasTrain: boolean, stage?: NpcStage): void {
		const visible = shouldShowMarketWalt(hasTrain, stage);
		this.actor.graphics.visible = visible;
		this.label.graphics.visible = visible;
		if (visible) {
			const pos = marketWaltPosition(stage);
			this.actor.pos = ex.vec(pos.x, pos.y);
			this.actor.z = 100 + Math.floor(pos.y);
			this.label.pos = ex.vec(pos.x, pos.y - FARM_NPC_HEIGHT - 6);
			this.label.z = 110 + Math.floor(pos.y);
		}
	}
}
