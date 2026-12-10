export type ShopProduct = {
  id: string; name: string; description: string; price: number; color: string;
  shape: "pack" | "bottle" | "headphones" | "book" | "lamp";
};
export type ShopLine = { id: string; quantity: number };
export type ShopOrder = { id: string; date: string; status: "Delivered" | "Shipped" | "Confirmed"; items: ShopLine[] };
export type ShopState = { path: string; cart: Record<string, number>; orders: ShopOrder[]; notice: string };

export const shopProducts: ShopProduct[] = [
  { id: "backpack", name: "Trail Backpack", description: "A lightweight pack for everyday adventures.", price: 5900, color: "#43766c", shape: "pack" },
  { id: "bottle", name: "Insulated Bottle", description: "Keep your favorite drink cool on the go.", price: 2400, color: "#477da7", shape: "bottle" },
  { id: "headphones", name: "Wireless Headphones", description: "Comfortable sound for work and travel.", price: 8900, color: "#8264ac", shape: "headphones" },
  { id: "notebook", name: "Everyday Notebook", description: "Room for plans, sketches, and new ideas.", price: 1200, color: "#bc7946", shape: "book" },
  { id: "lamp", name: "Desk Lamp", description: "Warm light for a more welcoming workspace.", price: 4500, color: "#b58e37", shape: "lamp" },
  { id: "tote", name: "Canvas Tote", description: "A reusable carryall for daily essentials.", price: 1800, color: "#a75f70", shape: "pack" },
];

const seedOrders: ShopOrder[] = [
  { id: "DEMO-1001", date: "2026-10-01", status: "Delivered", items: [{ id: "bottle", quantity: 2 }, { id: "notebook", quantity: 1 }] },
  { id: "DEMO-1002", date: "2026-10-08", status: "Shipped", items: [{ id: "lamp", quantity: 1 }] },
];

export const shopHost = "demo-shop.test";

export function initialShop(path = "/"): ShopState {
  return { path, cart: {}, orders: seedOrders.map(order => ({ ...order, items: order.items.map(item => ({ ...item })) })), notice: "" };
}

export const money = (cents: number) => `$${(cents / 100).toFixed(2)}`;
export const product = (id: string) => shopProducts.find(item => item.id === id)!;
export const cartLines = (state: ShopState): ShopLine[] =>
  Object.entries(state.cart).map(([id, quantity]) => ({ id, quantity }));
export const cartCount = (state: ShopState) => cartLines(state).reduce((sum, line) => sum + line.quantity, 0);
export const linesTotal = (lines: ShopLine[]) => lines.reduce((sum, line) => sum + product(line.id).price * line.quantity, 0);

/**
 * Applies one control activation. Targets are stable IDs rendered as `data-target` on the
 * shop's buttons and links, so manual clicks and agent actions share one code path.
 */
export function activate(state: ShopState, target: string, today = new Date().toISOString().slice(0, 10)): ShopState {
  const [kind, value = ""] = target.split(":");
  const cart = { ...state.cart };
  switch (kind) {
    case "nav": return { ...state, path: value || "/", notice: "" };
    case "add":
      cart[value] = (cart[value] ?? 0) + 1;
      return { ...state, cart, notice: `${product(value).name} added to cart. Cart now contains ${cartCount({ ...state, cart })} item(s).` };
    case "decrease":
      if ((cart[value] ?? 0) > 1) cart[value]--;
      else delete cart[value];
      return { ...state, cart, notice: "Cart updated." };
    case "remove":
      delete cart[value];
      return { ...state, cart, notice: "Item removed from cart." };
    case "place-order": {
      const items = cartLines(state);
      if (!items.length) return state;
      const order: ShopOrder = { id: `DEMO-${1001 + state.orders.length}`, date: today, status: "Confirmed", items };
      return { path: `/orders/${order.id}`, cart: {}, orders: [...state.orders, order], notice: "" };
    }
    default: return state;
  }
}

export type ShopScenario = { id: string; name: string; startPath: string; task: string };

export const shopScenarios: ShopScenario[] = [
  {
    id: "checkout",
    name: "Demo Shop",
    startPath: "/",
    task: "Add one Trail Backpack to the cart, check out, and stop when the order confirmation is visibly shown. No payment or login is needed.",
  },
  {
    id: "orders",
    name: "Demo Shop orders",
    startPath: "/orders",
    task: "Open order DEMO-1001 and stop when its items and delivery status are visibly shown.",
  },
];
