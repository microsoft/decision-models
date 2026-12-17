import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { Potluck } from "./potluck";

const requestMock = vi.fn();
vi.mock("@/lib/backend", async () => ({
  ...await vi.importActual<typeof import("@/lib/backend")>("@/lib/backend"),
  request: (...args: unknown[]) => requestMock(...args),
}));

afterEach(() => { cleanup(); requestMock.mockReset(); });

const dessertsOrMain = async (_path: string, options: RequestInit) => {
  const { dishes } = JSON.parse(options.body as string) as { dishes: { id: string; text: string }[] };
  return { answers: Object.fromEntries(dishes.map(dish => [dish.id, {
    course: /brisket/.test(dish.text) ? "main" : /chips/.test(dish.text) ? "snack" : /cider/.test(dish.text) ? "drink" : "dessert",
    probabilities: {}, vegetarian: 1,
  }])) };
};

describe("Potluck", () => {
  it("shows nothing until the user asks MD1, then plans from its live answers", async () => {
    requestMock.mockImplementation(dessertsOrMain);
    render(<Potluck />);
    expect(screen.getByText("Ask MD1 to sort the dishes")).toBeInTheDocument();
    expect(requestMock).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("button", { name: "Ask MD1 (8)" }));
    await waitFor(() => expect(screen.getByText("Need 2 more mains")).toBeInTheDocument());
    expect(screen.getByText(/8\/8/)).toBeInTheDocument();
    expect(requestMock).toHaveBeenCalledTimes(8);
  });

  it("asks only about an added dish, and re-asks everything on demand", async () => {
    requestMock.mockImplementation(dessertsOrMain);
    render(<Potluck />);
    fireEvent.click(screen.getByRole("button", { name: "Ask MD1 (8)" }));
    await screen.findByRole("button", { name: "Ask MD1 again" });
    fireEvent.change(screen.getByLabelText("Dish to add"), { target: { value: "smoked brisket" } });
    fireEvent.click(screen.getByRole("button", { name: "Add" }));
    expect(screen.getByText("Ask MD1 to sort 1 new dish")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Ask MD1 (1 new)" }));
    await waitFor(() => expect(screen.getByText("Need 1 more main")).toBeInTheDocument());
    expect(requestMock).toHaveBeenCalledTimes(9);
    expect(JSON.parse(requestMock.mock.calls[8][1].body).dishes).toEqual([expect.objectContaining({ text: "smoked brisket" })]);
    fireEvent.click(screen.getByRole("button", { name: "Ask MD1 again" }));
    await waitFor(() => expect(requestMock).toHaveBeenCalledTimes(18));
  });
});
