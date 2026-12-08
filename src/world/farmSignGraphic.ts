import * as ex from "excalibur";
import { signLines } from "./farmSignLayout";

const MIN_WIDTH = 54;
const MAX_WIDTH = 132;
const SIDE_PADDING = 9;
const LINE_HEIGHT = 12;
const FONT = "bold 10px sans-serif";

export function createFarmSignGraphic(text: string): ex.Canvas {
	const measure = document.createElement("canvas").getContext("2d");
	if (!measure) throw new Error("Could not measure farm sign text");
	measure.font = FONT;
	const textWidth = (line: string) => measure.measureText(line).width;
	const lines = signLines(
		text,
		(line) => textWidth(line) <= MAX_WIDTH - SIDE_PADDING * 2,
	);
	const width = Math.max(
		MIN_WIDTH,
		Math.ceil(Math.max(...lines.map(textWidth))) + SIDE_PADDING * 2,
	);
	const boardHeight = Math.max(26, lines.length * LINE_HEIGHT + 12);
	const height = boardHeight + 35;

	return new ex.Canvas({
		width,
		height,
		draw: (ctx) => {
			const center = width / 2;
			ctx.fillStyle = "#5b321c";
			ctx.fillRect(center - 6, 1, 12, height - 4);
			ctx.fillStyle = "#aa6733";
			ctx.fillRect(center - 4, 3, 7, height - 8);
			ctx.fillStyle = "#c78846";
			ctx.fillRect(center - 3, boardHeight + 8, 2, 22);

			const wood = ctx.createLinearGradient(0, 7, 0, 7 + boardHeight);
			wood.addColorStop(0, "#ebb266");
			wood.addColorStop(1, "#c27b3d");
			ctx.beginPath();
			ctx.roundRect(1, 7, width - 2, boardHeight, 5);
			ctx.fillStyle = wood;
			ctx.fill();
			ctx.lineWidth = 2;
			ctx.strokeStyle = "#633719";
			ctx.stroke();

			for (
				let y = 8 + boardHeight / 3;
				y < boardHeight + 4;
				y += boardHeight / 3
			) {
				ctx.fillStyle = "#8b4e251f";
				ctx.fillRect(4, Math.floor(y), width - 8, 1);
			}
			for (const x of [5, width - 7]) {
				for (const y of [12, boardHeight + 1]) {
					ctx.fillStyle = "#684126";
					ctx.fillRect(x, y, 2, 2);
					ctx.fillStyle = "#f3c98f";
					ctx.fillRect(x, y, 1, 1);
				}
			}
			ctx.font = FONT;
			ctx.fillStyle = "#211309";
			ctx.textAlign = "center";
			ctx.textBaseline = "middle";
			const firstLine =
				7 + (boardHeight - lines.length * LINE_HEIGHT) / 2 + LINE_HEIGHT / 2;
			lines.forEach((line, index) => {
				ctx.fillText(line, center, firstLine + index * LINE_HEIGHT);
			});
		},
	});
}
