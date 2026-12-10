import { cleanup, render, screen, within } from "@testing-library/react";
import { afterEach, expect, it } from "vitest";
import { demos, publicRepository, sourceUrl } from "@/lib/demos";
import { skills } from "@/lib/skills";
import Home from "./page";

afterEach(cleanup);

it("keeps every playground and its public source navigable from the card collection", () => {
  render(<Home />);
  const collection = screen.getByRole("region", { name: "Playgrounds" });
  expect(within(collection).getAllByRole("article")).toHaveLength(demos.length);
  for (const demo of demos) {
    const card = within(collection).getByRole("article", { name: demo.title });
    expect(within(card).getByRole("link", { name: `Open ${demo.title}` })).toHaveAttribute("href", demo.href);
    expect(within(card).getByRole("link", { name: `View ${demo.title} source` })).toHaveAttribute("href", sourceUrl(demo.id));
  }
});

it("presents community resources with navigable skills and contribution instructions", () => {
  render(<Home />);
  expect(screen.getByRole("heading", { level: 1, name: /Community\s*Resources/ })).toBeInTheDocument();
  const collection = screen.getByRole("region", { name: "Agent skills" });
  expect(collection).toHaveAttribute("id", "skills");
  expect(screen.getByRole("link", { name: "Skills" })).toHaveAttribute("href", "#skills");
  expect(within(collection).getAllByRole("article")).toHaveLength(skills.length);
  for (const skill of skills) {
    const card = within(collection).getByRole("article", { name: skill.title });
    expect(within(card).getByRole("link", { name: `Read ${skill.title} skill` })).toHaveAttribute("href", `${publicRepository}/blob/main/.github/skills/${skill.id}/SKILL.md`);
    expect(within(card).getByRole("link", { name: `Use ${skill.title} with an agent` })).toHaveAttribute("href", `${publicRepository}/blob/main/docs/adding-a-skill.md#use-a-skill`);
  }
  expect(within(collection).getByRole("link", { name: /Contribute a skill/ })).toHaveAttribute("href", `${publicRepository}/blob/main/docs/adding-a-skill.md`);
  expect(screen.getByRole("link", { name: /Contribute a resource/ })).toHaveAttribute("href", `${publicRepository}/blob/main/CONTRIBUTING.md`);
});

it("omits the removed Extraction playground and keeps local setup accessible from the hero", () => {
  render(<Home />);
  expect(screen.queryByRole("article", { name: "Extraction" })).not.toBeInTheDocument();
  const setupLink = screen.getByRole("link", { name: /Get started locally/ });
  expect(setupLink).toHaveAttribute("href", "#setup");
  expect(screen.getByRole("region", { name: "Local setup" })).toHaveAttribute("id", "setup");
});
