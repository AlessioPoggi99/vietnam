import { z } from "zod";
export const dates = Array.from(
  { length: 18 },
  (_, i) => "2027-01-" + String(i + 9).padStart(2, "0"),
);
const vietnamDate = new Intl.DateTimeFormat("sv-SE", {
  timeZone: "Asia/Ho_Chi_Minh",
});
export function today(time = new Date()) {
  const date = vietnamDate.format(time);
  return date < dates[0] ? dates[0] : date > dates[17] ? dates[17] : date;
}
export function departureNote(time = new Date()) {
  const date = vietnamDate.format(time);
  const days = (Date.parse(dates[0]) - Date.parse(date)) / 86_400_000;
  if (days > 1) return `Mancano ${days} giorni alla partenza! 🇻🇳`;
  if (days === 1) return "Domani si parte! 🇻🇳";
  if (days === 0) return "Readyyy! 🇻🇳";
  return "Qui è iniziato tutto! 🇻🇳";
}
export const west = "external-west";
const id = z.string().regex(/^[a-z][a-z0-9-]{0,39}$/);
const point = id.refine((v) => v !== west);
const label = z.string().max(120).regex(/\S/);
const place = z.strictObject({
  name: label,
  lon: z.number().min(102).max(110),
  lat: z.number().min(8).max(24),
  colorKey: z.string().regex(/^#[0-9a-fA-F]{6}$/),
});
const leg = z
  .strictObject({
    from: id.optional(),
    to: id.optional(),
    mode: z.enum([
      "flight",
      "bus",
      "road",
      "train",
      "motorbike",
      "boat",
      "tram",
      "unknown",
    ]),
    phase: z.enum(["sameDay", "depart", "arrive", "transit"]),
    confirmed: z.boolean(),
    overnight: z.boolean(),
    journey: id.optional(),
    label: label.optional(),
  })
  .refine(
    (l) =>
      ((l.from && l.to && l.from !== l.to) || (!l.confirmed && l.label)) &&
      (l.mode !== "unknown" || !l.confirmed) &&
      (![l.from, l.to].includes(west) || l.mode === "flight") &&
      l.overnight === (l.phase !== "sameDay") &&
      l.overnight === !!l.journey,
  );
const day = z.strictObject({
  date: z.enum(dates),
  label,
  activity: z.string().max(48).regex(/\S/).optional(),
  stops: z
    .array(
      z.strictObject({
        placeId: point,
        role: z.enum(["primary", "secondary", "transit", "future"]),
      }),
    )
    .max(4),
  legs: z.array(leg).max(4),
  uncertainty: label.optional(),
});
export const itinerary = z
  .strictObject({
    places: z.record(point, place),
    days: z.array(day).length(18),
  })
  .refine(({ places, days }) => {
    if (Object.keys(places).length > 20) return false;
    const active = new Map<string, string>();
    for (const [i, d] of days.entries()) {
      if (
        d.date !== dates[i] ||
        new Set(d.stops.map((s) => s.placeId)).size !== d.stops.length ||
        d.stops.some((s) => !Object.hasOwn(places, s.placeId))
      )
        return false;
      for (const l of d.legs) {
        if (
          [l.from, l.to].some(
            (k) => k && k !== west && !Object.hasOwn(places, k),
          )
        )
          return false;
        if (l.journey) {
          const sig = JSON.stringify([l.from, l.to, l.mode]);
          if (l.phase === "depart") {
            if (active.has(l.journey)) return false;
            active.set(l.journey, sig);
          } else if (active.get(l.journey) !== sig) return false;
          else if (l.phase === "arrive") active.delete(l.journey);
        }
      }
    }
    return !active.size;
  });
export type Day = z.infer<typeof day>;
export type Place = z.infer<typeof place>;
export type Leg = z.infer<typeof leg>;
export type Member = {
  displayName: string;
  order: number;
  role: "admin" | "member";
};
export type Row = {
  name: string;
  order: number;
  archived: boolean;
  createdBy: string;
  createdAt: unknown;
};
export type Section = Row & { kind: "packing" | "predeparture" };
export type Item = Row & { sectionId: string };
export type Status = {
  uid: string;
  itemId: string;
  updatedAt: unknown;
  value: "yes" | "no" | "maybe";
  packed?: true;
};
export type Note = {
  text: string;
  date: string;
  authorUid: string;
  archived: boolean;
  createdAt: { seconds: number } | null;
  updatedAt: unknown;
};
export type Data = {
  members: Member;
  days: Day;
  places: Place;
  sections: Section;
  items: Item;
  statuses: Status;
  notes: Note;
};
export type Table = keyof Data;
export type State = { [K in Table]: Record<string, Data[K]> };
export function empty(): State {
  return {
    members: {},
    places: {},
    days: {},
    sections: {},
    items: {},
    statuses: {},
    notes: {},
  };
}
export function sorted<T extends { order: number }>(rows: Record<string, T>) {
  return Object.entries(rows).sort(
    ([a, x], [b, y]) => x.order - y.order || (a < b ? -1 : a > b ? 1 : 0),
  );
}

export function loginAddress(input: string) {
  const account = input.trim();
  return account.includes("@")
    ? account
    : account.toLowerCase() + "@example.invalid";
}
