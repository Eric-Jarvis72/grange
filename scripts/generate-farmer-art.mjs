#!/usr/bin/env node
// Generates the placeholder four-direction farmer sheet.
// Run with `node scripts/generate-farmer-art.mjs` (or `pnpm art:farmer`).
//
// Layout matches `src/world/farmerSprite.ts`:
//   4 columns x 5 rows of 64x64 frames (256x320)
//   rows: 0 down, 1 up, 2 left, 3 right, 4 mounted (seated on a horse)
//   columns 0-2 are the walk cycle, column 1 is the neutral/idle pose,
//   column 3 is the one-shot interaction pose (arm reaching forward)
// Replace the PNG with hand art using the same grid; no code changes needed.
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { deflateSync } from "node:zlib";
import { fileURLToPath } from "node:url";

const ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
const OUT = join(
	ROOT,
	"public",
	"assets",
	"player_model",
	"Farmer 4-Direction-Sheet.png",
);

const FRAME = 64;
const COLUMNS = 4;
const ROWS = 5;
const WIDTH = FRAME * COLUMNS;
const HEIGHT = FRAME * ROWS;

/** Same palette as the emote atlas so the farmer stays consistent. */
const BLACK = [0, 0, 0, 255];
const GOLD = [240, 181, 65, 255];
const LIGHT_GOLD = [255, 238, 131, 255];
const PURPLE = [105, 36, 100, 255];
const DARK_PURPLE = [75, 29, 82, 255];
const BLUE = [104, 111, 153, 255];
const DARK_BLUE = [64, 73, 115, 255];
const SKIN = [189, 106, 98, 255];
const DARK_SKIN = [143, 77, 87, 255];

const pixels = Buffer.alloc(WIDTH * HEIGHT * 4);
/** Cell the current draw call is confined to; set at the start of each frame. */
let clipX = 0;
let clipY = 0;

function setPixel(x, y, color) {
	if (x < 0 || y < 0 || x >= WIDTH || y >= HEIGHT) return;
	// Never write outside the frame being drawn: `part()` outlines reach one
	// pixel past the shape and would otherwise land in a neighbouring cell.
	if (x < clipX || y < clipY || x >= clipX + FRAME || y >= clipY + FRAME) {
		return;
	}
	const i = (y * WIDTH + x) * 4;
	pixels[i] = color[0];
	pixels[i + 1] = color[1];
	pixels[i + 2] = color[2];
	pixels[i + 3] = color[3];
}

function rect(ox, oy, x, y, w, h, color) {
	for (let py = y; py < y + h; py++) {
		for (let px = x; px < x + w; px++) setPixel(ox + px, oy + py, color);
	}
}

/** A bordered part: black silhouette, then an inset body fill. */
function part(ox, oy, x, y, w, h, color) {
	rect(ox, oy, x - 1, y - 1, w + 2, h + 2, BLACK);
	rect(ox, oy, x, y, w, h, color);
}

/** Mirrors one 64x64 frame horizontally, for the right-facing row. */
function mirrorFrame(ox, oy) {
	for (let y = 0; y < FRAME; y++) {
		for (let x = 0; x < FRAME / 2; x++) {
			const a = ((oy + y) * WIDTH + (ox + x)) * 4;
			const b = ((oy + y) * WIDTH + (ox + FRAME - 1 - x)) * 4;
			const tmp = [
				pixels[a],
				pixels[a + 1],
				pixels[a + 2],
				pixels[a + 3],
			];
			pixels[a] = pixels[b];
			pixels[a + 1] = pixels[b + 1];
			pixels[a + 2] = pixels[b + 2];
			pixels[a + 3] = pixels[b + 3];
			pixels[b] = tmp[0];
			pixels[b + 1] = tmp[1];
			pixels[b + 2] = tmp[2];
			pixels[b + 3] = tmp[3];
		}
	}
}

/** step: 0 = legs together, 1 = left forward, 2 = right forward. */
function legOffsets(step) {
	if (step === 1) return { left: 3, right: 0 };
	if (step === 2) return { left: 0, right: 3 };
	return { left: 0, right: 0 };
}

function drawLegs(ox, oy, step, side = false) {
	const { left, right } = legOffsets(step);
	const stride = side ? (step === 1 ? 4 : step === 2 ? -4 : 0) : 0;
	const lx = 23 - stride;
	const rx = 35 + stride;
	if (side) {
		// Far leg sits behind and reads darker, near leg swings across it.
		part(ox, oy, lx, 44 + left, 6, 14 - left, DARK_BLUE);
		part(ox, oy, rx, 44 + right, 6, 14 - right, BLUE);
		rect(ox, oy, rx + 1, 45 + right, 2, 10 - right, DARK_BLUE);
		part(ox, oy, lx - 2, 56 + left, 10, 7, DARK_SKIN);
		part(ox, oy, rx - 2, 56 + right, 10, 7, DARK_SKIN);
		return;
	}
	part(ox, oy, lx, 44 + left, 6, 14 - left, BLUE);
	part(ox, oy, rx, 44 + right, 6, 14 - right, BLUE);
	rect(ox, oy, lx, 44 + left, 3, 12 - left, DARK_BLUE);
	rect(ox, oy, rx, 44 + right, 3, 12 - right, DARK_BLUE);
	part(ox, oy, lx - 2, 56 + left, 10, 7, DARK_SKIN);
	part(ox, oy, rx - 2, 56 + right, 10, 7, DARK_SKIN);
}

function drawTorso(ox, oy, wide = false) {
	const x = wide ? 20 : 22;
	const w = wide ? 24 : 20;
	part(ox, oy, x, 24, w, 21, PURPLE);
	rect(ox, oy, x + 3, 26, 3, 17, DARK_PURPLE);
	rect(ox, oy, x + w - 6, 26, 3, 17, DARK_PURPLE);
}

function drawHat(ox, oy, wide = true, back = false) {
	part(ox, oy, 22, 1, 20, 11, GOLD);
	rect(ox, oy, 25, 3, 14, 3, LIGHT_GOLD);
	part(ox, oy, wide ? 17 : 21, 11, wide ? 30 : 22, 5, GOLD);
	rect(ox, oy, wide ? 20 : 23, 12, wide ? 24 : 16, 1, LIGHT_GOLD);
	if (back) rect(ox, oy, 20, 14, 24, 2, DARK_PURPLE);
}

/** Front-facing farmer; the back view reuses it with the face hidden. */
function drawDown(ox, oy, step, act = false) {
	clipX = ox;
	clipY = oy;
	drawLegs(ox, oy, step);
	const swing = act ? -4 : step === 1 ? -1 : step === 2 ? 1 : 0;
	part(ox, oy, 17, 26 + swing, 6, 13, PURPLE);
	part(ox, oy, 41, 26 - swing, 6, 13, PURPLE);
	part(ox, oy, 17, 38 + swing, 6, 6, SKIN);
	part(ox, oy, 41, 38 - swing, 6, 6, SKIN);
	if (act) {
		// Reach: the leading hand comes forward and up.
		part(ox, oy, 15, 34, 8, 8, SKIN);
		rect(ox, oy, 17, 36, 4, 3, DARK_SKIN);
	}
	drawTorso(ox, oy);
	const bob = step === 1 ? -1 : 0;
	part(ox, oy, 24, 13 + bob, 16, 12, SKIN);
	rect(ox, oy, 27, 17 + bob, 2, 2, BLACK);
	rect(ox, oy, 35, 17 + bob, 2, 2, BLACK);
	rect(ox, oy, 29, 21 + bob, 6, 1, DARK_SKIN);
	drawHat(ox, oy);
}

function drawUp(ox, oy, step, act = false) {
	clipX = ox;
	clipY = oy;
	drawLegs(ox, oy, step);
	const swing = act ? -4 : step === 1 ? -1 : step === 2 ? 1 : 0;
	part(ox, oy, 17, 26 + swing, 6, 13, PURPLE);
	part(ox, oy, 41, 26 - swing, 6, 13, PURPLE);
	part(ox, oy, 17, 38 + swing, 6, 6, SKIN);
	part(ox, oy, 41, 38 - swing, 6, 6, SKIN);
	if (act) {
		part(ox, oy, 41, 34, 8, 8, SKIN);
		rect(ox, oy, 43, 36, 4, 3, DARK_SKIN);
	}
	drawTorso(ox, oy);
	const bob = step === 1 ? -1 : 0;
	part(ox, oy, 24, 13 + bob, 16, 12, DARK_PURPLE);
	rect(ox, oy, 26, 20 + bob, 12, 4, DARK_PURPLE);
	drawHat(ox, oy, true, true);
}

/** Left-facing profile; the right row is this frame mirrored. */
function drawLeft(ox, oy, step, act = false) {
	clipX = ox;
	clipY = oy;
	drawLegs(ox, oy, step, true);
	const swing = step === 1 ? -2 : step === 2 ? 1 : 0;
	// Far arm peeks out behind the torso.
	part(ox, oy, 40, 26 - swing, 7, 13, DARK_PURPLE);
	drawTorso(ox, oy, true);
	if (act) {
		// Arm punches forward at chest height when interacting.
		part(ox, oy, 20, 29, 14, 6, PURPLE);
		part(ox, oy, 15, 29, 6, 6, SKIN);
		rect(ox, oy, 16, 31, 4, 3, DARK_SKIN);
	} else {
		// Near arm rides the leading edge of the profile, so it reads as an
		// arm rather than disappearing into the torso.
		part(ox, oy, 17, 27 + swing, 7, 12, PURPLE);
		part(ox, oy, 17, 39 + swing, 7, 6, SKIN);
	}
	const bob = step === 1 ? -1 : 0;
	part(ox, oy, 24, 13 + bob, 16, 12, SKIN);
	rect(ox, oy, 26, 17 + bob, 2, 2, BLACK);
	rect(ox, oy, 35, 19 + bob, 4, 2, DARK_SKIN);
	drawHat(ox, oy);
}

/**
 * Seated pose used while riding: torso upright, near thigh across the flank,
 * calf down the horse's side, hand forward on the reins. `trot` shifts the
 * leg a pixel so the mounted walk cycle breathes.
 */
function drawMounted(ox, oy, trot = 0) {
	clipX = ox;
	clipY = oy;
	// Far leg, tucked behind the near one and darker for depth.
	part(ox, oy, 33, 45 + trot, 6, 10, DARK_BLUE);
	// Torso: same width as the standing farmer so the rider reads full size.
	part(ox, oy, 22, 20, 20, 25, PURPLE);
	rect(ox, oy, 25, 22, 3, 20, DARK_PURPLE);
	rect(ox, oy, 36, 22, 3, 20, DARK_PURPLE);
	// Near leg hangs straight down the horse's flank: thigh inside the torso
	// silhouette, calf and boot over the horse's side.
	part(ox, oy, 24, 43, 9, 8, BLUE);
	part(ox, oy, 26, 50 + trot, 7, 9, BLUE);
	rect(ox, oy, 28, 51 + trot, 3, 7, DARK_BLUE);
	part(ox, oy, 24, 58 + trot, 9, 5, DARK_SKIN);
	// Reins arm, reaching forward over the horse's neck.
	part(ox, oy, 38, 25, 6, 12, PURPLE);
	part(ox, oy, 38, 36, 6, 6, SKIN);
	// Head and hat.
	part(ox, oy, 24, 11, 16, 12, SKIN);
	rect(ox, oy, 26, 15, 2, 2, BLACK);
	rect(ox, oy, 35, 17, 4, 2, DARK_SKIN);
	drawHat(ox, oy);
}

const steps = [0, 1, 2];
steps.forEach((step, column) => {
	const ox = column * FRAME;
	drawDown(ox, 0 * FRAME, step);
	drawUp(ox, 1 * FRAME, step);
	drawLeft(ox, 2 * FRAME, step);
	drawLeft(ox, 3 * FRAME, step);
	mirrorFrame(ox, 3 * FRAME);
});

// Row 4: mounted poses. Columns 0-1 face left; 2-3 are their mirror.
drawMounted(0 * FRAME, 4 * FRAME, 0);
drawMounted(1 * FRAME, 4 * FRAME, 1);
drawMounted(2 * FRAME, 4 * FRAME, 0);
mirrorFrame(2 * FRAME, 4 * FRAME);
drawMounted(3 * FRAME, 4 * FRAME, 1);
mirrorFrame(3 * FRAME, 4 * FRAME);

// Column 3: the interaction pose, one per row.
const actOx = 3 * FRAME;
drawDown(actOx, 0 * FRAME, 0, true);
drawUp(actOx, 1 * FRAME, 0, true);
drawLeft(actOx, 2 * FRAME, 0, true);
drawLeft(actOx, 3 * FRAME, 0, true);
mirrorFrame(actOx, 3 * FRAME);

function crc32(buffer) {
	let crc = 0xffffffff;
	for (const byte of buffer) {
		crc ^= byte;
		for (let bit = 0; bit < 8; bit++) {
			crc = crc & 1 ? (crc >>> 1) ^ 0xedb88320 : crc >>> 1;
		}
	}
	return (crc ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
	const typeBytes = Buffer.from(type, "ascii");
	const length = Buffer.alloc(4);
	length.writeUInt32BE(data.length, 0);
	const crc = Buffer.alloc(4);
	crc.writeUInt32BE(crc32(Buffer.concat([typeBytes, data])), 0);
	return Buffer.concat([length, typeBytes, data, crc]);
}

function encodePng(buffer, width, height) {
	const stride = width * 4 + 1;
	const raw = Buffer.alloc(stride * height);
	for (let y = 0; y < height; y++) {
		raw[y * stride] = 0;
		buffer.copy(raw, y * stride + 1, y * width * 4, (y + 1) * width * 4);
	}
	const header = Buffer.alloc(13);
	header.writeUInt32BE(width, 0);
	header.writeUInt32BE(height, 4);
	header[8] = 8;
	header[9] = 6;
	const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
	return Buffer.concat([
		signature,
		chunk("IHDR", header),
		chunk("IDAT", deflateSync(raw)),
		chunk("IEND", Buffer.alloc(0)),
	]);
}

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, encodePng(pixels, WIDTH, HEIGHT));
console.log(`Wrote ${WIDTH}x${HEIGHT} farmer sheet to ${OUT}`);
