import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { CozyNight } from "./cozy-night";

const requestMock = vi.fn();
vi.mock("@/lib/backend", async () => ({
  ...await vi.importActual<typeof import("@/lib/backend")>("@/lib/backend"),
  request: (...args: unknown[]) => requestMock(...args),
}));

afterEach(() => { cleanup(); requestMock.mockReset(); });

describe("CozyNight", () => {
  it("turns a participant's picks into new questions for MD1", () => {
    render(<CozyNight />);
    expect(screen.getByRole("button", { name: "Ask MD1 (64)" })).toBeEnabled();
    fireEvent.click(screen.getAllByRole("button", { name: "Pick favourites" })[0]);
    fireEvent.click(screen.getByRole("button", { name: "Maya loves Uno" }));
    expect(screen.getByText("♥ Uno")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ask MD1 (64)" })).toBeEnabled();
    expect(requestMock).not.toHaveBeenCalled();
  });
});
