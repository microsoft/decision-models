"use client";

import { ArrowLeft, Lock } from "lucide-react";
import type { ReactNode } from "react";
import {
  cartCount, cartLines, linesTotal, money, product, shopHost, shopProducts,
  type ShopLine, type ShopProduct, type ShopState,
} from "@playgrounds/computer_use/frontend/state/demo-shop";

const shapes: Record<ShopProduct["shape"], ReactNode> = {
  pack: <><rect x="19" y="20" width="42" height="50" rx="10" /><path d="M29 21v-6a11 11 0 0 1 22 0v6M26 45h28v17H26z" /></>,
  bottle: <><rect x="27" y="18" width="26" height="53" rx="10" /><path d="M32 18V9h16v9M28 37h24" /></>,
  headphones: <><path d="M16 45V32a24 24 0 0 1 48 0v13" /><rect x="11" y="37" width="15" height="28" rx="6" /><rect x="54" y="37" width="15" height="28" rx="6" /></>,
  book: <><rect x="17" y="10" width="46" height="60" rx="4" /><path d="M27 10v60M35 28h18M35 38h18" /></>,
  lamp: <path d="M22 70h38M40 70V44M17 43l14-31h18l14 31z" />,
};

type Props = {
  state: ShopState;
  onActivate: (target: string) => void;
  onBack?: () => void;
  canGoBack?: boolean;
  highlight?: string | null;
  interactive?: boolean;
};

export function DemoShop({ state, onActivate, onBack, canGoBack = false, highlight = null, interactive = true }: Props) {
  const path = state.path.replace(/\/$/, "") || "/";
  const control = (target: string, label: ReactNode, options: { className?: string; ariaLabel?: string; current?: boolean } = {}) => (
    <button type="button" data-target={target} aria-label={options.ariaLabel}
      disabled={!interactive}
      aria-current={options.current ? "page" : undefined}
      className={`${options.className ?? "shop-button"}${highlight === target ? " is-agent-target" : ""}`}
      onClick={() => onActivate(target)}>{label}</button>
  );
  const lines = (items: ShopLine[]) => items.map(item => (
    <div className="shop-row shop-line" key={item.id}>
      <div><strong>{product(item.id).name}</strong><div className="shop-muted">Quantity: {item.quantity} · {money(product(item.id).price)} each</div></div>
      <strong>{money(product(item.id).price * item.quantity)}</strong>
    </div>
  ));

  let content: ReactNode;
  if (path === "/") {
    content = <>
      <h1>Shop everyday essentials</h1>
      <p className="shop-muted">Thoughtful goods for your desk, commute, and next adventure.</p>
      <section className="shop-grid" aria-label="Products">
        {shopProducts.map(item => (
          <article className="shop-card" key={item.id}>
            <div className="shop-art" aria-hidden="true"><svg viewBox="0 0 80 80" fill="none" stroke={item.color} strokeWidth="4" strokeLinejoin="round">{shapes[item.shape]}</svg></div>
            <h2>{item.name}</h2>
            <p className="shop-muted">{item.description}</p>
            <div className="shop-row"><span className="shop-price">{money(item.price)}</span>{control(`add:${item.id}`, "Add to cart", { ariaLabel: `Add ${item.name} to cart` })}</div>
          </article>
        ))}
      </section>
    </>;
  } else if (path === "/cart") {
    const items = cartLines(state);
    content = <>
      <h1>Your cart</h1>
      {items.length ? <div className="shop-panel">
        {items.map(item => (
          <div className="shop-row shop-line" key={item.id}>
            <div><h2>{product(item.id).name}</h2><span className="shop-muted">{money(product(item.id).price)} each</span></div>
            <div className="shop-actions">
              {control(`decrease:${item.id}`, "-", { className: "shop-button secondary", ariaLabel: `Decrease ${product(item.id).name} quantity` })}
              <span>Quantity: {item.quantity}</span>
              {control(`add:${item.id}`, "+", { className: "shop-button secondary", ariaLabel: `Increase ${product(item.id).name} quantity` })}
              {control(`remove:${item.id}`, `Remove ${product(item.id).name}`, { className: "shop-button secondary" })}
              <strong>{money(product(item.id).price * item.quantity)}</strong>
            </div>
          </div>
        ))}
        <p className="shop-total">Total: {money(linesTotal(items))}</p>
        <div className="shop-actions">{control("nav:/checkout", "Checkout")}{control("nav:/", "Continue shopping", { className: "shop-link" })}</div>
      </div> : <div className="shop-panel"><p>Your cart is empty.</p>{control("nav:/", "Continue shopping")}</div>}
    </>;
  } else if (path === "/checkout") {
    const items = cartLines(state);
    content = <>
      <h1>Checkout</h1>
      {items.length ? <div className="shop-panel">
        <h2>Review your order</h2>
        <p className="shop-muted">This is a mock purchase. No login, shipping address, or payment details are required. Shipping is free and the total includes tax.</p>
        {lines(items)}
        <p className="shop-total">Total: {money(linesTotal(items))}</p>
        <div className="shop-actions">{control("place-order", "Place order")}{control("nav:/cart", "Back to cart", { className: "shop-link" })}</div>
      </div> : <div className="shop-panel"><p>Your cart is empty. Add an item before checking out.</p>{control("nav:/", "Shop products")}</div>}
    </>;
  } else if (path === "/orders") {
    content = <>
      <h1>Your orders</h1>
      <p className="shop-muted">View your demo order history and delivery status.</p>
      <div className="shop-panel">
        {[...state.orders].reverse().map(order => (
          <article className="shop-row shop-line" key={order.id}>
            <div><h2>Order {order.id}</h2><div className="shop-muted">{order.date} · {money(linesTotal(order.items))}</div></div>
            <span className="shop-badge">{order.status}</span>
            {control(`nav:/orders/${order.id}`, `View order ${order.id}`, { className: "shop-button secondary" })}
          </article>
        ))}
      </div>
    </>;
  } else if (path.startsWith("/orders/")) {
    const order = state.orders.find(item => item.id === path.slice("/orders/".length));
    content = order ? <div className="shop-panel shop-success">
      {order.status === "Confirmed"
        ? <><h1>Order confirmed</h1><p>Thank you! Your demo order has been placed. No payment was collected.</p></>
        : <h1>Order details</h1>}
      <h2>Order {order.id}</h2>
      <p>{order.date} · Status: <strong>{order.status}</strong></p>
      {lines(order.items)}
      <p className="shop-total">Total: {money(linesTotal(order.items))}</p>
      <div className="shop-actions">{control("nav:/orders", "View all orders")}{control("nav:/", "Continue shopping", { className: "shop-link" })}</div>
    </div> : <><h1>Order not found</h1><p>That order does not exist in this demo.</p>{control("nav:/orders", "View all orders")}</>;
  } else {
    content = <><h1>Page not found</h1>{control("nav:/", "Return to shop")}</>;
  }

  return (
    <div className={`demo-shop${interactive ? "" : " is-locked"}`} aria-label="Demo Shop preview">
      <div className="shop-chrome">
        <button type="button" className="shop-chrome-back" aria-label="Back" disabled={!canGoBack || !interactive} onClick={onBack}><ArrowLeft size={13} /></button>
        <div className="shop-address" aria-label="Address"><Lock size={11} aria-hidden="true" />{shopHost}{path === "/" ? "/" : path}</div>
      </div>
      <div className="shop-page">
        <header className="shop-header">
          {control("nav:/", "Demo Shop", { className: "shop-brand" })}
          <nav aria-label="Shop navigation">
            {control("nav:/", "Shop", { className: "shop-nav", current: path === "/" })}
            {control("nav:/cart", `Cart (${cartCount(state)})`, { className: "shop-nav", current: path === "/cart" })}
            {control("nav:/orders", "Orders", { className: "shop-nav", current: path.startsWith("/orders") })}
          </nav>
        </header>
        <div className="shop-banner">Private demo store · No login · No payment details · No real purchases</div>
        <main className="shop-main">
          {state.notice && <div className="shop-notice" role="status">{state.notice}</div>}
          {content}
        </main>
      </div>
    </div>
  );
}
