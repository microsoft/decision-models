import { describe, expect, it } from "vitest";
import { personalPicks, rankCozy } from "./policy";
import type { Activity, Participant } from "./types";

describe("rankCozy", () => {
  const activity = (id: string, minutes: number, maxPlayers = 8): Activity => ({
    id, name: id, emoji: "", kind: "game", minutes, minPlayers: 2, maxPlayers, description: "",
  });
  const people: Participant[] = [
    { id: "a", name: "A", emoji: "", likes: "" },
    { id: "b", name: "B", emoji: "", likes: "", passed: ["party"] },
  ];

  it("filters by time and group size, then ranks so nobody is miserable", () => {
    const activities = [activity("party", 30), activity("puzzle", 30), activity("cards", 30), activity("marathon", 200), activity("duel", 30, 1)];
    const md1: Record<string, [number, number]> = { party: [4, 4], puzzle: [2.5, 2.5], cards: [4, 1], marathon: [4, 4], duel: [4, 4] };
    const rows = rankCozy(activities, people, (act, person) => md1[act.id][person.id === "a" ? 0 : 1], { minutes: 60 });
    const by = Object.fromEntries(rows.map(row => [row.activity.id, row]));
    expect(by.puzzle.rank).toBe(1);
    expect(by.cards.rank).toBe(2);
    expect(by.party.scores.b).toBe(0);
    expect(by.marathon.reason).toBe("Needs 200 min");
    expect(by.duel.reason).toBe("Max 1 players");
    expect(by.cards.holdout).toBe("b");
  });

  it("shows a singer their karaoke pick even when the group picks something else", () => {
    const activities = [activity("karaoke", 60), activity("cocoa", 30)];
    const md1: Record<string, [number, number]> = { karaoke: [3.8, 0], cocoa: [1.6, 2.4] };
    const singers = [{ id: "a", name: "Zoe", emoji: "", likes: "Loves singing" }, { id: "b", name: "Leo", emoji: "", likes: "" }];
    const rows = rankCozy(activities, singers, (act, person) => md1[act.id][person.id === "a" ? 0 : 1], { minutes: 90 });
    expect(rows[0].reason).toBeUndefined();
    expect(personalPicks(rows, singers).a?.id).toBe("karaoke");
    expect(rows[1].rank).toBe(1);
    expect(rows[0].holdout).toBe("b");
  });
});
