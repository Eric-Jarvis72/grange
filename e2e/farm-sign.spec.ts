import { expect, test } from "@playwright/test";
import {
	movePlayerNear,
	registerFast,
	uniqueName,
	unlockTrain,
	waitForWorld,
	walkUntilPrompt,
} from "./helpers";

test("farm owners can edit their sign and visitors can read it", async ({
	page,
}) => {
	const owner = uniqueName("SignOwner");
	await registerFast(page, owner);
	const approachSign = (currentPage: typeof page) =>
		movePlayerNear(currentPage, 395, 435, 18);

	await approachSign(page);
	await expect(page.getByTestId("travel-prompt")).toHaveText(
		"Press E to edit the farm sign",
	);
	await page.keyboard.press("e");
	const sign = page.getByTestId("farm-sign-dialog");
	await sign.getByLabel("Message for visitors").fill("Welcome to my farm!");
	await sign.getByRole("button", { name: "Save" }).click();
	await expect(sign).toBeHidden();

	await page.reload();
	await waitForWorld(page);
	await approachSign(page);
	await page.keyboard.press("e");
	await expect(sign.getByLabel("Message for visitors")).toHaveValue(
		"Welcome to my farm!",
	);
	await page.keyboard.press("Escape");
	await expect(sign).toBeHidden();

	await unlockTrain(page);
	await walkUntilPrompt(page, ["a", "w"], "enter the farmhouse", 20_000);
	await page.keyboard.press("e");
	await page.getByTestId("house-visibility-toggle").click();
	await expect(page.getByTestId("house-visibility-toggle")).toContainText(
		"Public",
	);
	await page.getByTestId("house-close").click();
	await page.keyboard.press("Escape");
	await page.getByTestId("logout").click();
	await page.waitForURL("**/");

	await registerFast(page, uniqueName("SignVisitor"));
	await unlockTrain(page);
	await page.goto(`/farms/${encodeURIComponent(owner)}`);
	await waitForWorld(page);
	await approachSign(page);
	await expect(page.getByTestId("travel-prompt")).toHaveText(
		"Press E to read the farm sign",
	);
	await page.keyboard.press("e");
	await expect(sign).toContainText("Welcome to my farm!");
	await expect(sign.getByRole("textbox")).toHaveCount(0);
	await page.keyboard.press("Escape");
	await expect(sign).toBeHidden();
});
