import { useEffect, useState } from "react";
import {
	formatClockCountdown,
	worldClockReading,
} from "../../shared/mechanics";
import { useGameStore } from "../store";
import "./worldClock.css";

/**
 * Compact world clock in the top-right corner. The server owns the day/night
 * cycle; this repaints the extrapolated snapshot once a second so the display
 * keeps ticking between broadcasts.
 */
export function WorldClock() {
	const time = useGameStore((s) => s.worldTime);
	const [now, setNow] = useState(() => Date.now());

	useEffect(() => {
		const timer = window.setInterval(() => setNow(Date.now()), 1_000);
		return () => window.clearInterval(timer);
	}, []);

	if (!time) return null;

	const reading = worldClockReading(time, now);
	const nextLabel = reading.nextPhase === "night" ? "Dusk" : "Dawn";

	return (
		<div
			className="world-clock"
			data-testid="world-clock"
			data-phase={reading.phase}
			role="status"
			aria-label={`${reading.phase === "day" ? "Day" : "Night"} ${reading.clock}`}
		>
			<span className="world-clock-phase" data-testid="world-clock-phase">
				{reading.phase === "day" ? "Day" : "Night"}
			</span>
			<span className="world-clock-time" data-testid="world-clock-time">
				{reading.clock}
			</span>
			<span className="world-clock-next" data-testid="world-clock-next">
				{nextLabel} in {formatClockCountdown(reading.msUntilNextPhase)}
			</span>
		</div>
	);
}
