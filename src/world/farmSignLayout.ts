const MAX_LINES = 4;

/** Wraps at measured word boundaries, splitting words that exceed the board width. */
export function signLines(
	text: string,
	fits: (line: string) => boolean,
): string[] {
	const lines: string[] = [];
	for (const paragraph of text.split("\n")) {
		let line = "";
		for (const word of paragraph.trim().split(/[^\S\n]+/u)) {
			const joined = line ? `${line} ${word}` : word;
			if (fits(joined)) {
				line = joined;
				continue;
			}
			if (line) lines.push(line);
			line = "";
			for (const character of word) {
				if (line && !fits(line + character)) {
					lines.push(line);
					line = "";
				}
				line += character;
			}
		}
		lines.push(line);
	}
	if (lines.length <= MAX_LINES) return lines;
	const visible = lines.slice(0, MAX_LINES);
	const last = Array.from(visible[MAX_LINES - 1].trimEnd());
	while (last.length && !fits(`${last.join("")}…`)) last.pop();
	visible[MAX_LINES - 1] = `${last.join("")}…`;
	return visible;
}
