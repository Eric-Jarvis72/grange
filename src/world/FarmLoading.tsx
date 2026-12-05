import type { Ref } from "react";

export function FarmCanvas({ canvasRef, area, ready, failed }: {
	canvasRef: Ref<HTMLCanvasElement>;
	area: string;
	ready: boolean;
	failed: boolean;
}) {
	return (
		<>
			{!ready && <FarmLoading failed={failed} />}
			<canvas
				ref={canvasRef}
				className="farm-map-canvas"
				aria-label={`${area} map. Use WASD or arrow keys to walk.`}
			/>
		</>
	);
}

function FarmLoading({ failed }: { failed: boolean }) {
	return (
		<div className="farm-loading" role={failed ? "alert" : "status"}>
			<h1>Grange</h1>
			<p>{failed ? "The world could not load." : "Loading your farm…"}</p>
			{failed && (
				<button type="button" onClick={() => window.location.reload()}>
					Try again
				</button>
			)}
		</div>
	);
}
