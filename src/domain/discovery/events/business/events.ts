export type FoodEvent = {
    id: string;
    name: string;
    participants: string[];
};

export const FOOD_EVENTS: FoodEvent[] = [
    { id: "burgermaster", name: "BurgerMaster", participants: [] },
    { id: "salchimaster", name: "SalchiMaster", participants: [] },
];
