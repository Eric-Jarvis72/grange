import { expect, type Page } from "@playwright/test";
import {
	multiplayerTest as test,
	registerFast,
	uniqueName,
	waitForHubPeer,
} from "./helpers";

async function attr(page: Page, name: string): Promise<string> {
	return (await page.locator(".farm-map-page").getAttribute(name)) ?? "";
}

/**
 * Voice smoke test: two players in the same hub opt in, discover each other's
 * voice ids, negotiate a WebRTC connection over localhost, and only transmit
 * while push-to-talk is held.
 */
test("two hub players join voice and use push-to-talk", async ({
	twoPlayers,
}) => {
	test.setTimeout(120_000);
	const [alice, bob] = await twoPlayers();
	const aliceName = uniqueName("VoiceAlice");
	const bobName = uniqueName("VoiceBob");

	// The storyline gate in main hides untrained players from hub presence, so
	// both accounts need a train before they can see each other.
	await registerFast(alice, aliceName, { area: "marketplace", train: true });
	await registerFast(bob, bobName, { area: "marketplace", train: true });
	await waitForHubPeer(alice, bobName);
	await waitForHubPeer(bob, aliceName);

	// Voice is enabled from the pause menu (the in-world HUD only shows an
	// active session). Escape opens and closes the menu.
	for (const page of [alice, bob]) {
		await page.bringToFront();
		await page.keyboard.press("Escape");
		await page.getByTestId("pause-menu").waitFor({ state: "visible" });
		await page.getByTestId("voice-toggle").click();
		await page.keyboard.press("Escape");
	}

	// getUserMedia settles a beat after the toggle click, and a loaded runner
	// can take longer than the default attribute timeout.
	await expect
		.poll(() => attr(alice, "data-voice-state"), { timeout: 20_000 })
		.toBe("live");
	await expect
		.poll(() => attr(bob, "data-voice-state"), { timeout: 20_000 })
		.toBe("live");

	await expect
		.poll(() => attr(alice, "data-voice-peers"), { timeout: 15_000 })
		.toContain(bobName);
	await expect
		.poll(() => attr(bob, "data-voice-peers"), { timeout: 15_000 })
		.toContain(aliceName);

	// Both contexts run on the same host, so host candidates connect quickly.
	await expect
		.poll(() => attr(alice, "data-voice-connected"), { timeout: 20_000 })
		.toBe("1");

	await alice.bringToFront();
	await alice.keyboard.down("v");
	await expect(alice.locator(".farm-map-page")).toHaveAttribute(
		"data-voice-transmitting",
		"true",
	);
	// Bob receives the speaking event and shows Alice's mic badge.
	await expect
		.poll(() => attr(bob, "data-voice-speaking"), { timeout: 10_000 })
		.toContain(aliceName);
	await alice.keyboard.up("v");
	await expect(alice.locator(".farm-map-page")).toHaveAttribute(
		"data-voice-transmitting",
		"false",
	);
	await expect
		.poll(() => attr(bob, "data-voice-speaking"), { timeout: 10_000 })
		.not.toContain(aliceName);

	await alice.getByTestId("voice-mute").click();
	await expect(alice.getByTestId("voice-status")).toHaveText("Muted");

	await alice.getByTestId("voice-disable").click();
	await expect(alice.locator(".farm-map-page")).toHaveAttribute(
		"data-voice-state",
		"off",
	);
});
