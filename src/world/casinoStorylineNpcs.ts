import * as ex from "excalibur";
import type { NpcStage } from "../../shared/types";
import { CASINO_POKER_TABLE } from "./casinoData";
import { createNameLabel } from "./nameLabel";

export const CASINO_BARNABY_POS = {
	x: CASINO_POKER_TABLE.x,
	y: CASINO_POKER_TABLE.y - 70,
} as const;
export const CASINO_FELIX_POS = {
	x: CASINO_POKER_TABLE.x - 100,
	y: CASINO_POKER_TABLE.y - 15,
} as const;

export function shouldShowCasinoStoryNpcs(
	hasTrain: boolean,
	stage?: NpcStage,
): boolean {
	if (hasTrain) return false;
	return stage !== "poker_won" && stage !== "unlocked";
}

export class CasinoStorylineNpcs {
	readonly barnaby: ex.Actor;
	readonly barnabyLabel: ex.Actor;
	readonly felix: ex.Actor;
	readonly felixLabel: ex.Actor;

	constructor(scene: ex.Scene) {
		this.barnaby = new ex.Actor({
			pos: ex.vec(CASINO_BARNABY_POS.x, CASINO_BARNABY_POS.y),
			width: 32,
			height: 32,
			anchor: ex.vec(0.5, 1),
			z: 100 + Math.floor(CASINO_BARNABY_POS.y),
		});
		this.barnaby.graphics.use(
			new ex.Rectangle({
				width: 32,
				height: 32,
				color: ex.Color.fromHex("#3b82f6"),
				strokeColor: ex.Color.fromHex("#1e3a8a"),
				lineWidth: 3,
			}),
		);
		this.barnaby.graphics.visible = false;
		scene.add(this.barnaby);

		this.barnabyLabel = createNameLabel("Barnaby", "#93c5fd");
		this.barnabyLabel.pos = ex.vec(
			CASINO_BARNABY_POS.x,
			CASINO_BARNABY_POS.y - 36,
		);
		this.barnabyLabel.z = this.barnaby.z + 10;
		this.barnabyLabel.graphics.visible = false;
		scene.add(this.barnabyLabel);

		this.felix = new ex.Actor({
			pos: ex.vec(CASINO_FELIX_POS.x, CASINO_FELIX_POS.y),
			width: 32,
			height: 32,
			anchor: ex.vec(0.5, 1),
			z: 100 + Math.floor(CASINO_FELIX_POS.y),
		});
		this.felix.graphics.use(
			new ex.Rectangle({
				width: 32,
				height: 32,
				color: ex.Color.fromHex("#10b981"),
				strokeColor: ex.Color.fromHex("#065f46"),
				lineWidth: 3,
			}),
		);
		this.felix.graphics.visible = false;
		scene.add(this.felix);

		this.felixLabel = createNameLabel("Felix", "#a7f3d0");
		this.felixLabel.pos = ex.vec(CASINO_FELIX_POS.x, CASINO_FELIX_POS.y - 36);
		this.felixLabel.z = this.felix.z + 10;
		this.felixLabel.graphics.visible = false;
		scene.add(this.felixLabel);
	}

	update(hasTrain: boolean, stage?: NpcStage): void {
		const visible = shouldShowCasinoStoryNpcs(hasTrain, stage);
		this.barnaby.graphics.visible = visible;
		this.barnabyLabel.graphics.visible = visible;
		this.felix.graphics.visible = visible;
		this.felixLabel.graphics.visible = visible;
	}
}
