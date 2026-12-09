import { farmChannelFor, reasonOf } from "../socket";
import type { LivestockProductId } from "./livestockProducts";

export function livestockProductAction(
	owner: string,
	action: "collect" | "butcher",
	animal: number | string,
): Promise<{ item?: LivestockProductId; error?: string }> {
	const channel = farmChannelFor(owner);
	if (!channel) return Promise.resolve({ error: "Your farm is disconnected." });
	return new Promise((resolve) => {
		channel
			.push("livestockProduct", {
				action,
				...(typeof animal === "number" ? { id: animal } : { species: animal }),
			})
			.receive("ok", (payload: { item: LivestockProductId }) =>
				resolve(payload),
			)
			.receive("error", (error: unknown) =>
				resolve({ error: reasonOf(error) ?? "Could not handle livestock." }),
			)
			.receive("timeout", () =>
				resolve({
					error: "Connection timed out. Check your barn before retrying.",
				}),
			);
	});
}
