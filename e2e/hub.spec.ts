import { expect, type Page } from "@playwright/test";
import { MARKETPLACE_PLAYER_SPAWN } from "../src/world/marketplaceData";
import {
	expectArea,
	hubPeerList,
	registerFast,
	multiplayerTest as test,
	uniqueName,
	unlockTrain,
	useDoor,
	waitForHubPeer,
	waitForHubPeerGone,
	waitForWorld,
	walkUntilPrompt,
	worldPoint,
	worldUrl,
} from "./helpers";

/**
 * Hops straight into the marketplace hub. The train trip is covered once in
 * `journey.spec.ts`; multiplayer specs only care about presence.
 */
async function enterMarketplaceHub(page: Page): Promise<void> {
	await page.goto(worldUrl("marketplace"));
	await waitForWorld(page);
}

/**
 * One presence flow: marketplace peers, area separation, and leaving a hub.
 *
 * The two halves used to be separate tests, each paying for two accounts and
 * two world boots. They describe one continuous session, so they share it.
 */
test("players share the marketplace, the casino, and their own farms", async ({
	twoPlayers,
}) => {
	const [alice, bob] = await twoPlayers();
	const aliceName = uniqueName("Alice");
	const bobName = uniqueName("Bob");

	await registerFast(alice, aliceName);
	await unlockTrain(alice);
	await registerFast(bob, bobName);
	await unlockTrain(bob);

	// Farms stay private: neither player is a peer of the other.
	expect(await hubPeerList(alice)).not.toContain(bobName);
	expect(await hubPeerList(bob)).not.toContain(aliceName);

	await enterMarketplaceHub(alice);
	await enterMarketplaceHub(bob);

	await waitForHubPeer(alice, bobName);
	await waitForHubPeer(bob, aliceName);
	// The local player is never their own peer.
	expect(await hubPeerList(alice)).not.toContain(aliceName);

	// Both spawned at the same point, so Alice can bonk Bob with the shovel.
	// Click above the peer's feet to land inside the avatar's hit box.
	await alice.keyboard.press("7");
	const peer = await worldPoint(
		alice,
		MARKETPLACE_PLAYER_SPAWN.x,
		MARKETPLACE_PLAYER_SPAWN.y - 32,
	);
	await alice.mouse.click(peer.x, peer.y);
	await expect(alice.getByTestId("notification-feed")).toContainText("BONK!");

	// Bob leaves for the casino; he disappears from the marketplace.
	await bob.bringToFront();
	await walkUntilPrompt(bob, ["w"], "enter the casino");
	await useDoor(bob);
	await expectArea(bob, /^Casino map/, 10_000);

	await waitForHubPeerGone(alice, bobName);
	// The suite shares one server, so another spec's player may legitimately be
	// in the casino: assert that Alice did not carry over, not that it is empty.
	expect(await hubPeerList(bob)).not.toContain(aliceName);

	// Alice joins him and both are visible in the casino.
	await alice.bringToFront();
	await walkUntilPrompt(alice, ["w"], "enter the casino");
	await useDoor(alice);
	await expectArea(alice, /^Casino map/, 10_000);

	await waitForHubPeer(alice, bobName);
	await waitForHubPeer(bob, aliceName);

	// Alice returns to her farm, which is not a hub, so Bob loses her.
	await alice.goto(worldUrl());
	await waitForWorld(alice);
	await waitForHubPeerGone(bob, aliceName);
});
