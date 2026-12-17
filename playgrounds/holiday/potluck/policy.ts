/** Application code for Potluck Visualizer: counts MD1's course labels against what the table needs. */
import { USABLE } from "../frontend/client";
import { courses, type Course, type Guest, type PotluckAnswer } from "./types";

export const COURSE_LABELS: Record<Course, string> = {
  main: "Mains", side: "Sides", veg: "Salads & veg", dessert: "Desserts", drink: "Drinks", snack: "Snacks",
};
const SINGULAR: Record<Course, [string, string]> = {
  main: ["main", "mains"], side: ["side", "sides"], veg: ["salad or veg dish", "salads or veg dishes"],
  dessert: ["dessert", "desserts"], drink: ["drink", "drinks"], snack: ["snack", "snacks"],
};

export function potluckTargets(people: number): Record<Course, number> {
  return {
    main: Math.ceil(people / 6), side: Math.ceil(people / 6), veg: Math.ceil(people / 10),
    dessert: Math.ceil(people / 10), drink: Math.ceil(people / 12), snack: Math.ceil(people / 12),
  };
}

export interface PotluckSpread {
  counts: Record<Course, number>;
  targets: Record<Course, number>;
  status: Record<Course, "need" | "ok" | "over">;
  callouts: { course: Course; tone: "need" | "over"; text: string }[];
  vegetarianMains: number;
  balance: number;
}

export function potluckSpread(guests: Guest[], answer: (guest: Guest) => PotluckAnswer | undefined, people: number): PotluckSpread {
  const targets = potluckTargets(people);
  const counts = Object.fromEntries(courses.map(course => [course, 0])) as Record<Course, number>;
  let vegetarianMains = 0;
  for (const guest of guests) {
    const result = answer(guest);
    if (!result) continue;
    counts[result.course]++;
    if (result.course === "main" && result.vegetarian >= USABLE) vegetarianMains++;
  }
  const status = Object.fromEntries(courses.map(course => [course,
    counts[course] < targets[course] ? "need" : counts[course] > Math.max(2, targets[course] * 2) ? "over" : "ok"])) as PotluckSpread["status"];
  const callouts: PotluckSpread["callouts"] = [];
  for (const course of courses) {
    const gap = targets[course] - counts[course];
    if (status[course] === "need") callouts.push({ course, tone: "need", text: `Need ${gap} more ${SINGULAR[course][gap === 1 ? 0 : 1]}` });
  }
  for (const course of courses) {
    if (status[course] === "over") callouts.push({ course, tone: "over", text: `${COURSE_LABELS[course].replace(/s$/, "")} overflow: ${counts[course]} for ${people} people` });
  }
  const covered = courses.reduce((sum, course) => sum + Math.min(counts[course], targets[course]), 0);
  const needed = courses.reduce((sum, course) => sum + targets[course], 0);
  const excess = courses.reduce((sum, course) => sum + Math.max(0, counts[course] - targets[course] * 2), 0);
  const balance = Math.max(0, Math.round((covered / needed) * 100 - excess * 5));
  return { counts, targets, status, callouts, vegetarianMains, balance };
}
