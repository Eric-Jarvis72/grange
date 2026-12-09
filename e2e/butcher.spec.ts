import { expect, test } from "@playwright/test";
import { registerFast, uniqueName, useDoor, walkUntilPrompt } from "./helpers";

test("the marketplace butcher opens and requires an animal before confirming", async ({
	page,
}) => {
	await registerFast(page, uniqueName("ButcherVisit"), { area: "marketplace" });
	await walkUntilPrompt(page, ["d"], "visit the butcher", 20_000);
	await useDoor(page);

	const shop = page.getByRole("dialog", { name: "Butcher shop" });
	await expect(
		shop.getByRole("button", { name: "Confirm order" }),
	).toBeDisabled();
	await shop.getByRole("button", { name: "Close" }).click();
	await expect(shop).toBeHidden();
});

test("the butcher processes a carried pig", async ({ page }) => {
	await registerFast(page, uniqueName("ButcherOrder"), { area: "marketplace" });
	const bought = await page.request.post("/api/livestock/buy", {
		data: { animal: "pig" },
	});
	expect(bought.ok()).toBeTruthy();
	await page.reload();
	await walkUntilPrompt(page, ["d"], "visit the butcher", 20_000);
	await useDoor(page);

	const shop = page.getByRole("dialog", { name: "Butcher shop" });
	await shop.getByRole("button", { name: /pig.*1 carried/i }).click();
	await shop.getByRole("button", { name: "Confirm order" }).click();
	await expect(shop.getByRole("status")).toContainText("5 × Pork");
	await expect(
		shop.getByRole("button", { name: /pig.*0 carried/i }),
	).toBeDisabled();
	await shop.getByRole("button", { name: "Close" }).click();
	await page.getByTestId("open-inventory").click();
	const pork = page
		.getByTestId("inventory-panel")
		.locator('[data-item="pork"]');
	await expect(pork).toHaveAttribute("data-count", "5");
});
