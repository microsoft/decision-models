import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { demos, sourceUrl } from "@/lib/demos";
import Home from "./page";

afterEach(cleanup);

it("keeps every playground and its public source navigable from the card collection", () => {
  render(<Home />);
  const collection = screen.getByRole("region", { name: "Explore the collection" });
  expect(within(collection).getAllByRole("article")).toHaveLength(demos.length);
  for (const demo of demos) {
    const card = within(collection).getByRole("article", { name: demo.title });
    expect(within(card).getByRole("link", { name: `Open ${demo.title}` })).toHaveAttribute("href", demo.href);
    expect(within(card).getByRole("link", { name: `View ${demo.title} source` })).toHaveAttribute("href", sourceUrl(demo.id));
  }
});

it("discloses editor-only previews and keeps local setup accessible from the hero", () => {
  render(<Home />);
  const extraction = screen.getByRole("article", { name: "Extraction" });
  expect(within(extraction).getByText("Editor only")).toBeInTheDocument();
  const setupLink = screen.getByRole("link", { name: /Get started locally/ });
  expect(setupLink).toHaveAttribute("href", "#setup");
  expect(screen.getByRole("region", { name: "From exploring to building." })).toHaveAttribute("id", "setup");
});
