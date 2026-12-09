import { describe, expect, it } from "vitest";
import { CROPS, STANDARD_CROPS } from "../../shared/crops";
import { FISH, FISH_ORDER, RODS, ROD_ORDER } from "./fishingData";
import {
	clampQuantity,
	MARKET_CATEGORIES,
	MARKET_ITEMS,
	MARKETS,
	maxSeedPurchase,
} from "./marketData";

describe("market definitions", () => {
	it("gives the seed market a seeds tab", () => {
		expect(MARKETS.seed.categories).toEqual(["seeds"]);
		expect(MARKETS.seed.defaultCategory).toBe("seeds");
	});

	it("gives the produce market a separate Animal Products tab", () => {
		expect(MARKETS.produce.categories).toEqual([
			"sell",
			"animal-products",
			"fish",
			"rods",
			"tools",
			"train",
		]);
		expect(MARKETS.produce.defaultCategory).toBe("sell");
	});

	it("lists every configured category and gives it empty slots", () => {
		for (const market of Object.values(MARKETS)) {
			for (const id of market.categories) {
				const category = MARKET_CATEGORIES[id];
				expect(category.id).toBe(id);
				expect(category.label.length).toBeGreaterThan(0);
				expect(category.slots).toBeGreaterThan(0);
			}
			expect(market.categories).toContain(market.defaultCategory);
		}
	});

	it("sells one seed per standard crop, priced from the crop registry", () => {
		expect(MARKET_CATEGORIES.seeds.items).toEqual([
			"wheat-seed",
			"lettuce-seed",
			"tomato-seed",
		]);

		const wheat = MARKET_ITEMS["wheat-seed"];
		expect(wheat.kind).toBe("buy");
		expect(wheat.price).toBe(CROPS.wheat.seedCost);
		expect(wheat.quantity).toBe(1);

		const tomato = MARKET_ITEMS["tomato-seed"];
		expect(tomato.price).toBe(CROPS.tomato.seedCost);
	});

	it("sells each produce item at its crop's value", () => {
		expect(MARKET_CATEGORIES.sell.items).toEqual([
			"wheat",
			"lettuce",
			"tomato",
			"midas_wheat",
			"frost_lettuce",
			"sunburst_tomato",
		]);

		const tomato = MARKET_ITEMS.tomato;
		expect(tomato.kind).toBe("sell");
		expect(tomato.price).toBe(CROPS.tomato.sellValue);
		expect(tomato.quantity).toBe(1);

		expect(MARKET_ITEMS.midas_wheat.price).toBe(CROPS.midas_wheat.sellValue);
	});

	it("sells every fish at its catch value", () => {
		expect(MARKET_CATEGORIES.fish.items).toEqual([...FISH_ORDER]);
		for (const id of FISH_ORDER) {
			const item = MARKET_ITEMS[id];
			expect(item.kind).toBe("sell");
			expect(item.price).toBe(FISH[id].value);
			expect(item.quantity).toBe(1);
		}
	});

	it("offers every rod as a one-off purchase, capped at 10,000", () => {
		expect(MARKET_CATEGORIES.rods.items).toEqual([...ROD_ORDER]);
		for (const id of ROD_ORDER) {
			const item = MARKET_ITEMS[id];
			expect(item.kind).toBe("buy");
			expect(item.price).toBe(RODS[id].cost);
			expect(item.quantity).toBe(1);
		}
		expect(MARKET_ITEMS.master.price).toBe(10_000);
	});

	it("offers the sprinkler at the hardware store", () => {
		expect(MARKETS.hardware.categories).toEqual([
			"materials",
			"equipment",
			"build",
			"supplies",
		]);
		expect(MARKETS.hardware.defaultCategory).toBe("materials");
		expect(MARKET_CATEGORIES.materials.items).toEqual([
			"wood-plank",
			"stone",
			"nails",
		]);
		expect(MARKET_ITEMS["wood-plank"].price).toBe(20);
		expect(MARKET_ITEMS.stone.price).toBe(15);
		expect(MARKET_ITEMS.nails.price).toBe(5);
		expect(MARKET_CATEGORIES.supplies.items).toEqual(["sprinkler"]);
		expect(MARKET_CATEGORIES.equipment.items).toEqual([
			"hoe",
			"watering-can",
			"scythe",
			"shovel",
		]);
		expect(MARKET_CATEGORIES.build.items).toEqual(["fence", "gate"]);
		expect(MARKET_ITEMS.sprinkler.kind).toBe("buy");
		expect(MARKET_ITEMS.sprinkler.price).toBe(75);
		expect(MARKET_ITEMS.fence.price).toBe(5);
		expect(MARKET_ITEMS.gate.price).toBe(25);
	});

	it("clamps sell quantities into the 1..max range", () => {
		expect(clampQuantity(5, 10)).toBe(5);
		expect(clampQuantity(0, 10)).toBe(1);
		expect(clampQuantity(-4, 10)).toBe(1);
		expect(clampQuantity(99, 10)).toBe(10);
		expect(clampQuantity(3, 0)).toBe(1);
		expect(clampQuantity(Number.NaN, 10)).toBe(1);
	});
});

describe("crop economy", () => {
	it("makes every standard crop profitable on its first harvest", () => {
		for (const crop of STANDARD_CROPS) {
			const def = CROPS[crop];
			expect(def.seedCost).toBeGreaterThan(0);
			expect(def.sellValue).toBeGreaterThan(def.seedCost);
		}
	});

	it("pays more for rare variants than their standard family", () => {
		expect(CROPS.midas_wheat.sellValue).toBeGreaterThan(CROPS.wheat.sellValue);
		expect(CROPS.frost_lettuce.sellValue).toBeGreaterThan(
			CROPS.lettuce.sellValue,
		);
		expect(CROPS.sunburst_tomato.sellValue).toBeGreaterThan(
			CROPS.tomato.sellValue,
		);
	});

	it("rewards a tomato's second harvest more than a lettuce crop", () => {
		const tomatoTotal = CROPS.tomato.sellValue * CROPS.tomato.harvests;
		expect(tomatoTotal).toBeGreaterThan(CROPS.lettuce.sellValue);
	});
});

describe("maxSeedPurchase", () => {
	it("caps a bulk buy by what the balance affords", () => {
		// 100 grangecoin at $8 a seed buys 12, not 13.
		expect(maxSeedPurchase(8, 100, 10)).toBe(12);
	});

	it("caps a bulk buy by the remaining room in the stack", () => {
		// Room for 4 more seeds even though the balance could afford more.
		expect(maxSeedPurchase(1, 100, 95)).toBe(4);
	});

	it("returns 0 when a single seed is out of reach", () => {
		expect(maxSeedPurchase(8, 7, 0)).toBe(0);
		expect(maxSeedPurchase(8, 0, 0)).toBe(0);
	});

	it("ignores a non-positive price", () => {
		expect(maxSeedPurchase(0, 100, 0)).toBe(0);
		expect(maxSeedPurchase(-2, 100, 0)).toBe(0);
	});
});
