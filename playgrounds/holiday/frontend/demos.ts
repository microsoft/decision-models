import { publicRepository } from "@/lib/demos";

export interface HolidayDemo {
  slug: string;
  /** This demo's folder inside the open-source Holiday Playground. */
  source: string;
  title: string;
  emoji: string;
  kicker: string;
  hook: string;
  md1: string;
  code: string;
}

export const holidayDemos: HolidayDemo[] = [
  {
    slug: "leftover-remix", source: "playgrounds/holiday/leftover_remix", title: "Leftover Remix", emoji: "🥡", kicker: "Ingredient matching",
    hook: "What's in the fridge × what you could cook. MD1 checks every pairing; code picks the best set of dishes.",
    md1: "Can this item go in that dish?", code: "Best set of dishes for your time and energy",
  },
  {
    slug: "carry-on", source: "playgrounds/holiday/carry_on", title: "Carry-on Only", emoji: "🧳", kicker: "Multimodal packing",
    hook: "Tell it the trip. MD1 looks at every photo in the closet; code fills the bag.",
    md1: "Does it pack? Is it useful for this trip?", code: "What fits in one carry-on",
  },
  {
    slug: "cozy-night", source: "playgrounds/holiday/cozy_night", title: "Cozy Night Picker", emoji: "🕯️", kicker: "Group alignment",
    hook: "Everyone says what they like. MD1 scores every activity for every person; code finds the one nobody hates.",
    md1: "How much would each person enjoy it?", code: "Fits the time and the whole group",
  },
  {
    slug: "potluck", source: "playgrounds/holiday/potluck", title: "Potluck Visualizer", emoji: "🥧", kicker: "Classification",
    hook: "Six desserts, zero mains? MD1 classifies what everyone's bringing; the dashboard makes it obvious.",
    md1: "Which course is it? Is it vegetarian?", code: "Counts against what the table needs",
  },
];

/** Open-source folder for a demo, or the whole Holiday Playground. */
export function holidaySourceUrl(demo?: HolidayDemo) {
  return `${publicRepository}/tree/main/${demo?.source ?? "playgrounds/holiday"}`;
}

export function getHolidayDemo(slug: string) {
  return holidayDemos.find(demo => demo.slug === slug);
}
