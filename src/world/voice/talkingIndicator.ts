import * as ex from "excalibur";

const INK = ex.Color.fromHex("#241208");
const CREAM = ex.Color.fromHex("#fff4d6");

/**
 * A tiny microphone badge drawn above an avatar while they are transmitting.
 *
 * Built from rasters instead of an image so it needs no asset prefetch and
 * stays crisp at the pixel-art zoom. The actor defaults to hidden.
 */
export function createTalkingIndicator(): ex.Actor {
	const icon = new ex.GraphicsGroup({
		members: [
			{
				graphic: new ex.Circle({ radius: 9, color: INK, opacity: 0.8 }),
				offset: ex.vec(0, 0),
			},
			{
				graphic: new ex.Circle({ radius: 2.6, color: CREAM }),
				offset: ex.vec(0, -3),
			},
			{
				graphic: new ex.Rectangle({ width: 5.2, height: 6, color: CREAM }),
				offset: ex.vec(0, 0),
			},
			{
				graphic: new ex.Circle({ radius: 2.6, color: CREAM }),
				offset: ex.vec(0, 3),
			},
			{
				graphic: new ex.Rectangle({ width: 1.6, height: 4, color: CREAM }),
				offset: ex.vec(0, 6.5),
			},
			{
				graphic: new ex.Rectangle({ width: 6, height: 1.6, color: CREAM }),
				offset: ex.vec(0, 8.5),
			},
		],
	});
	const actor = new ex.Actor({ pos: ex.vec(0, 0), z: 0 });
	actor.graphics.use(icon);
	actor.graphics.visible = false;
	return actor;
}
