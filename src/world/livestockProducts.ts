import type { AnimalId } from "./livestockData";

export const livestockProducts = {
	egg: { name: "Egg", emoji: "🥚", price: 4, icon: "/assets/items/egg.webp" },
	milk: {
		name: "Milk",
		emoji: "🥛",
		price: 12,
		icon: "/assets/items/milk.webp",
	},
	wool: { name: "Wool", emoji: "🧶", price: 18 },
	chicken: {
		name: "Chicken",
		emoji: "🍗",
		price: 5,
		icon: "/assets/items/chicken.webp",
	},
	beef: {
		name: "Beef",
		emoji: "🥩",
		price: 10,
		icon: "/assets/items/beef.webp",
	},
	mutton: {
		name: "Mutton",
		emoji: "🥩",
		price: 8,
		icon: "/assets/items/mutton.webp",
	},
	pork: {
		name: "Pork",
		emoji: "🥓",
		price: 18,
		icon: "/assets/items/pork.webp",
	},
};

export type LivestockProductId = keyof typeof livestockProducts;
export const livestockProductIds = Object.keys(
	livestockProducts,
) as LivestockProductId[];

export const animalProducts = {
	hen: { collect: "collect an egg", meat: "chicken", count: 3 },
	cow: { collect: "milk the cow", meat: "beef", count: 8 },
	sheep: { collect: "shear the sheep", meat: "mutton", count: 5 },
	pig: { collect: null, meat: "pork", count: 5 },
} satisfies Record<
	AnimalId,
	{ collect: string | null; meat: LivestockProductId; count: number }
>;
