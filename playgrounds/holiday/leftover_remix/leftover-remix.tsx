"use client";

import { useMemo, useState } from "react";
import { ChefHat, Clock, Plus, Refrigerator, X } from "lucide-react";
import { askLeftovers } from "./client";
import { perItem, useAnswerCache } from "../frontend/client";
import { USABLE } from "../frontend/client";
import { planLeftovers } from "./policy";
import { catalog, leftoverKey, type Dish, type FridgeItem } from "./types";
import { PaneHeading } from "../frontend/holiday-frame";
import { RunBar } from "../frontend/run-bar";

const DISH_COLORS = Array.from({ length: 8 }, (_, index) => `var(--dish-${index + 1})`);
const ENERGY = [{ value: 1, label: "Low" }, { value: 2, label: "Some" }, { value: 3, label: "Lots" }];
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 30) || "item";

export function LeftoverRemix() {
  const [items, setItems] = useState<FridgeItem[]>(catalog.fridge);
  const [dishes, setDishes] = useState<Dish[]>(catalog.dishes);
  const [maxMinutes, setMaxMinutes] = useState(60);
  const [maxEffort, setMaxEffort] = useState(2);
  const [maxDishes, setMaxDishes] = useState(2);
  const [itemDraft, setItemDraft] = useState("");
  const [dishDraft, setDishDraft] = useState("");
  const [showMatrix, setShowMatrix] = useState(false);
  const cache = useAnswerCache<number>();

  const p = (item: FridgeItem, dish: Dish) => cache.get(leftoverKey(item.name, dish.name));
  const pairs = items.flatMap(item => dishes.map(dish => ({ item, dish })));
  const missing = pairs.filter(({ item, dish }) => p(item, dish) === undefined);
  const ready = pairs.length > 0 && missing.length === 0;
  const plan = useMemo(() => ready ? planLeftovers(items, dishes,
    (itemId, dishId) => cache.get(leftoverKey(items.find(i => i.id === itemId)!.name, dishes.find(d => d.id === dishId)!.name)),
    { maxMinutes, maxEffort, maxDishes }) : { dishes: [], assignment: {}, minutes: 0, score: 0, skipped: {} },
  [ready, items, dishes, maxMinutes, maxEffort, maxDishes, cache]);

  const run = (all: boolean) => {
    const needItems = all ? items : items.filter(item => missing.some(pair => pair.item.id === item.id));
    const needDishes = all ? dishes : dishes.filter(dish => missing.some(pair => pair.dish.id === dish.id));
    void cache.run(perItem(needItems, () => needDishes.length, item => askLeftovers([item], needDishes)));
  };
  const color = (dishId: string) => DISH_COLORS[dishes.findIndex(dish => dish.id === dishId) % DISH_COLORS.length];

  const addItem = (item: FridgeItem) => {
    if (items.length >= 14 || items.some(existing => existing.name.toLowerCase() === item.name.toLowerCase())) return;
    const id = items.some(existing => existing.id === item.id) ? `${item.id}-${items.length}` : item.id;
    setItems([...items, { ...item, id }]); setItemDraft("");
  };
  const addDish = (dish: Dish) => {
    if (dishes.length >= 8 || dishes.some(existing => existing.name.toLowerCase() === dish.name.toLowerCase())) return;
    const id = dishes.some(existing => existing.id === dish.id) ? `${dish.id}-${dishes.length}` : dish.id;
    setDishes([...dishes, { ...dish, id }]); setDishDraft("");
  };

  return (
    <div className="holiday-grid leftover">
      <section className="holiday-panel" aria-labelledby="fridge-title">
        <PaneHeading id="fridge-title" icon={<Refrigerator size={14} />} title="The fridge" count={items.length} />
        <div className="holiday-pane-body">
        <div className="fridge">
          <div className="fridge-main">
          <div className="fridge-shelves">
            {items.map(item => {
              const dishId = plan.assignment[item.id];
              return (
                <div key={item.id} className="fridge-item" data-used={dishId ? "true" : undefined}
                  style={dishId ? { ["--dish" as string]: color(dishId) } : undefined}>
                  <span className="fridge-emoji" aria-hidden="true">{item.emoji}</span>
                  <span className="fridge-name">{item.name}</span>
                  <span className={`fridge-useby${item.useBy <= 1 ? " fridge-useby-urgent" : ""}`}>{item.useBy <= 1 ? "Use today" : `${item.useBy} days`}</span>
                  {dishId && <span className="fridge-to" aria-label={`Goes into ${dishes.find(d => d.id === dishId)?.name}`}>→ {dishes.find(d => d.id === dishId)?.emoji}</span>}
                  <button type="button" className="holiday-icon-button" aria-label={`Remove ${item.name}`} onClick={() => setItems(items.filter(i => i.id !== item.id))}><X size={13} /></button>
                </div>
              );
            })}
          </div>
          </div>
        </div>
        <form className="holiday-add" onSubmit={event => { event.preventDefault(); if (itemDraft.trim()) addItem({ id: slug(itemDraft), name: itemDraft.trim(), emoji: "🥡", useBy: 3 }); }}>
          <input value={itemDraft} onChange={event => setItemDraft(event.target.value)} placeholder="Add to fridge…" aria-label="Fridge item to add" maxLength={80} />
          <button type="submit" className="playground-secondary" disabled={!itemDraft.trim() || items.length >= 14}><Plus size={15} aria-hidden="true" /> Add</button>
        </form>
        <div className="holiday-suggestions">
          {catalog.extras.filter(extra => !items.some(item => item.name === extra.name)).map(extra => (
            <button key={extra.id} type="button" onClick={() => addItem(extra)} disabled={items.length >= 14}>{extra.emoji} {extra.name}</button>
          ))}
        </div>
        </div>
      </section>

      <section className="holiday-panel" aria-labelledby="dishes-title">
        <PaneHeading id="dishes-title" icon={<ChefHat size={14} />} title="Tonight's plan">
          <span className="holiday-hint">{plan.dishes.length ? `${plan.dishes.length} dish${plan.dishes.length > 1 ? "es" : ""} · ${plan.minutes} min · uses ${Object.keys(plan.assignment).length}/${items.length} items` : ready ? "Nothing fits these limits" : `Ask MD1 to check ${missing.length} pairings`}</span>
        </PaneHeading>
        <div className="holiday-pane-body">
        <div className="holiday-controls">
          <label className="holiday-slider"><span><Clock size={13} aria-hidden="true" /> Time: <b>{maxMinutes} min</b></span>
            <input type="range" min={10} max={120} step={5} value={maxMinutes} onChange={event => setMaxMinutes(Number(event.target.value))} /></label>
          <div className="holiday-control"><span>Energy</span>
            <div className="holiday-tabs" role="group" aria-label="Cooking energy">
              {ENERGY.map(level => <button key={level.value} type="button" aria-pressed={maxEffort === level.value} onClick={() => setMaxEffort(level.value)}>{level.label}</button>)}
            </div></div>
          <div className="holiday-control"><span>Dishes</span>
            <div className="holiday-tabs" role="group" aria-label="Number of dishes">
              {[1, 2, 3].map(count => <button key={count} type="button" aria-pressed={maxDishes === count} onClick={() => setMaxDishes(count)}>{count}</button>)}
            </div></div>
        </div>
        <ul className="dish-list">
          {dishes.map(dish => {
            const chosen = plan.dishes.includes(dish.id);
            const used = items.filter(item => plan.assignment[item.id] === dish.id);
            return (
              <li key={dish.id} className="dish-card" data-chosen={chosen ? "true" : undefined} style={{ ["--dish" as string]: color(dish.id) }}>
                <span className="dish-emoji" aria-hidden="true">{dish.emoji}</span>
                <span className="dish-body">
                  <b>{dish.name}</b>
                  <small>{dish.minutes} min · {"●".repeat(dish.effort)}{"○".repeat(3 - dish.effort)} effort</small>
                  {chosen
                    ? <span className="dish-uses">{used.map(item => <span key={item.id} title={item.name}>{item.emoji}</span>)} <em>uses {used.length}</em></span>
                    : plan.skipped[dish.id] && <span className="dish-skip">{plan.skipped[dish.id]}</span>}
                </span>
                {chosen && <span className="dish-check" aria-label="Chosen">✓</span>}
                <button type="button" className="holiday-icon-button" aria-label={`Remove ${dish.name}`} onClick={() => setDishes(dishes.filter(d => d.id !== dish.id))}><X size={13} /></button>
              </li>
            );
          })}
        </ul>
        <form className="holiday-add" onSubmit={event => { event.preventDefault(); if (dishDraft.trim()) addDish({ id: slug(dishDraft), name: dishDraft.trim(), emoji: "🍽️", needs: "", minutes: 30, effort: 2, minItems: 2 }); }}>
          <input value={dishDraft} onChange={event => setDishDraft(event.target.value)} placeholder="Add a dish idea…" aria-label="Dish to add" maxLength={80} />
          <button type="submit" className="playground-secondary" disabled={!dishDraft.trim() || dishes.length >= 8}><Plus size={15} aria-hidden="true" /> Add</button>
        </form>
        <div className="holiday-suggestions">
          {catalog.extraDishes.filter(extra => !dishes.some(dish => dish.name === extra.name)).map(extra => (
            <button key={extra.id} type="button" onClick={() => addDish(extra)} disabled={dishes.length >= 8}>{extra.emoji} {extra.name}</button>
          ))}
        </div>
        <button type="button" className="holiday-link-button" aria-expanded={showMatrix} onClick={() => setShowMatrix(!showMatrix)}>
          {showMatrix ? "Hide" : "Show"} all {pairs.length} MD1 pairings
        </button>
        {showMatrix && (
          <div className="pair-matrix" role="table" aria-label="MD1 usability of each fridge item in each dish">
            <div role="row" className="pair-row pair-head"><span role="columnheader" />{dishes.map(dish => <span role="columnheader" key={dish.id} title={dish.name}>{dish.emoji}</span>)}</div>
            {items.map(item => (
              <div role="row" className="pair-row" key={item.id}>
                <span role="rowheader" title={item.name}>{item.emoji} {item.name}</span>
                {dishes.map(dish => {
                  const value = p(item, dish);
                  return <span role="cell" key={dish.id} className="pair-cell" data-usable={value !== undefined && value >= USABLE ? "true" : undefined}
                    style={value !== undefined ? { ["--p" as string]: value } : undefined} title={value === undefined ? "Not asked yet" : `${Math.round(value * 100)}% usable`}>
                    {value === undefined ? "·" : Math.round(value * 100)}
                  </span>;
                })}
              </div>
            ))}
          </div>
        )}
        </div>
        <RunBar slug="leftover-remix" missing={missing.length} total={pairs.length} status={cache.status} unit="pairings" onRun={run} />
      </section>
    </div>
  );
}
