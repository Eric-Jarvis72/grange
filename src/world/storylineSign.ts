import * as ex from "excalibur";

export const FARM_SIGN_POS = { x: 1040, y: 550 } as const;
export const FARM_SIGN_REACH = 80;

export function isNearFarmSign(x: number, y: number): boolean {
	return (
		Math.hypot(x - FARM_SIGN_POS.x, y - FARM_SIGN_POS.y) <= FARM_SIGN_REACH
	);
}

export function shouldShowFarmSign(hasTrain: boolean, stage?: string): boolean {
	if (hasTrain) return false;
	return (
		stage === "complete" || stage === "casino_directed" || stage === "poker_won"
	);
}

export class StorylineSign {
	readonly actor: ex.Actor;

	constructor(scene: ex.Scene) {
		this.actor = new ex.Actor({
			pos: ex.vec(FARM_SIGN_POS.x, FARM_SIGN_POS.y),
			width: 36,
			height: 36,
			anchor: ex.vec(0.5, 1),
			z: 100 + Math.floor(FARM_SIGN_POS.y),
			color: ex.Color.fromHex("#8b5a2b"),
		});
		this.actor.graphics.visible = false;
		scene.add(this.actor);
	}

	setVisible(visible: boolean): void {
		this.actor.graphics.visible = visible;
	}

	/** Shows the sign only when the storyline needs it and the train is gone. */
	syncVisibility(hasTrain: boolean, stage?: string): void {
		this.setVisible(shouldShowFarmSign(hasTrain, stage));
	}

	handleClick(worldPos: ex.Vector): boolean {
		if (!this.actor.graphics.visible) return false;
		const halfW = 24;
		const height = 40;
		const x = this.actor.pos.x;
		const y = this.actor.pos.y;
		return (
			worldPos.x >= x - halfW &&
			worldPos.x <= x + halfW &&
			worldPos.y >= y - height &&
			worldPos.y <= y + 10
		);
	}
}
