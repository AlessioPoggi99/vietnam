import type { Day, Leg, Place } from "./model.ts";
import { west } from "./model.ts";
import { esc } from "./escape.ts";
type Geometry = { coordinates: number[][][][] };
export const modes = {
  flight: ["Aereo", "#99c6ff", "8 5"],
  bus: ["Bus", "#f7c479", ""],
  road: ["Transfer", "#d4d9e3", ""],
  train: ["Treno", "#c4a5ff", "8 3 2 3"],
  motorbike: ["Moto", "#82debb", "6 2"],
  boat: ["Barca", "#63d7df", "3 3"],
  tram: ["Tram", "#f2a5d1", ""],
  unknown: ["Trasferimento", "#a5aab3", "1 4"],
};
export const phases = {
  depart: "partenza",
  arrive: "arrivo",
  transit: "in viaggio",
  sameDay: "",
};
export function stroke(l: Leg, d: string) {
  const [, color, dash] =
    modes[l.confirmed || !l.from || !l.to ? l.mode : "unknown"];
  const path = (w: number, c: string) =>
    `<path d="${d}" stroke="${c}" stroke-width="${w}" stroke-dasharray="${dash || "none"}" stroke-linecap="round" fill="none"/>`;
  return l.mode === "tram"
    ? path(4, color) + path(1, "#181b20")
    : path(l.mode === "road" ? 1.5 : 2.4, color);
}
// The train glyph is a diagram symbol. Only the arrival point has coordinates.
function incomingTrain(
  l: Leg,
  [x, y]: number[],
  w: number,
  h: number,
  scale: number,
) {
  const side = x > w / 2 ? -1 : 1;
  const top = y > h / 2.5 ? -1 : 1;
  const tx = x + side * Math.min(48, w * 0.12);
  const ty = y + top * Math.min(115, scale * 2.45);
  const d = `M${tx},${ty} Q${x},${(ty + y) / 2} ${x},${y}`;
  const color = modes.train[1];
  return `<g data-train="${l.phase}">
 <mask id="rail-${l.phase}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><path class="draw" pathLength="1" d="${d}" fill="none" stroke="white" stroke-width="9"/></mask>
 <g mask="url(#rail-${l.phase})" opacity="${l.phase === "depart" ? 0.8 : 1}">${stroke(l, d)}</g>
 <g transform="translate(${tx} ${ty})" stroke="${color}" stroke-width="1.6" stroke-linecap="round" fill="#171421">
 <rect x="-10" y="-13" width="20" height="23" rx="5"/>
 <rect x="-6" y="-8" width="12" height="8" rx="2" fill="${color}"/>
 <path d="M-5 5h1m8 0h1M-5 10l-3 4m13-4 3 4M-6 13H6"/></g></g>`;
}
export function renderMap(
  geo: Geometry,
  w: number,
  h: number,
  day: Day | undefined,
  places: Record<string, Place>,
) {
  if (!w || !h) return "";
  // Equidistant cylindrical projection with standard parallel at 16° N.
  const scale = Math.min((h - 58) / 15, (w - 88) / 7.4);
  const project = ([lon, lat]: number[]) => [
    w / 2 + (lon - 105.85) * Math.cos((16 * Math.PI) / 180) * scale,
    h / 2 + (15.87 - lat) * scale,
  ];
  const shape = geo.coordinates
    .flat()
    .map(
      (r) =>
        "M" +
        r
          .map((p) =>
            project(p)
              .map((v) => v.toFixed(2))
              .join(","),
          )
          .join("L") +
        "Z",
    )
    .join("");
  const xy = (id: string) => project([places[id].lon, places[id].lat]);
  let routes = "",
    pins = "",
    labels = "";
  day?.legs.forEach((l, i) => {
    if (l.mode === "train" && l.overnight && !l.from && l.to && places[l.to]) {
      routes += incomingTrain(l, xy(l.to), w, h, scale);
      return;
    }
    if (!l.from || !l.to) return;
    const ext = l.from === west || l.to === west;
    if (!ext && (!places[l.from] || !places[l.to])) return;
    if (ext && !places[l.from === west ? l.to : l.from]) return;
    const edge = [
      -2,
      Math.min(h - 8, xy(l.from === west ? l.to : l.from)[1] + h * 0.22),
    ];
    const [x, y] = l.from === west ? edge : xy(l.from),
      [u, v] = l.to === west ? edge : xy(l.to);
    const len = Math.hypot(u - x, v - y) || 1;
    const bend =
      l.mode === "flight"
        ? ext
          ? 0
          : Math.min(w * 0.32, len * 0.35)
        : len < 24
          ? 24
          : 0;
    const cx = ext
      ? Math.max(x, u) * 0.42
      : (x + u) / 2 - ((v - y) * bend) / len;
    const cy = ext ? Math.min(y, v) - 20 : (y + v) / 2 + ((u - x) * bend) / len;
    const d = `M${x},${y}Q${cx},${cy} ${u},${v}`;
    const opacity = { depart: 0.83, arrive: 1, transit: 0.65, sameDay: 1 }[
      l.phase
    ];
    routes += `<mask id="draw${i}" maskUnits="userSpaceOnUse" x="0" y="0" width="${w}" height="${h}"><path class="draw" pathLength="1" d="${d}" fill="none" stroke="white" stroke-width="9"/></mask><g opacity="${opacity}" mask="url(#draw${i})">${stroke(l, d)}</g>`;
  });
  const points = (day?.stops ?? [])
    .filter((s) => places[s.placeId])
    .map((s) => ({ ...s, xy: xy(s.placeId) }))
    .sort((a, b) => a.xy[1] - b.xy[1]);
  const used: number[] = [];
  for (const point of points) {
    const {
      placeId,
      role,
      xy: [x, y],
    } = point;
    const near = Math.min(
      ...points
        .filter((p) => p !== point)
        .map((p) => Math.hypot(p.xy[0] - x, p.xy[1] - y)),
    );
    const place = places[placeId],
      color = place.colorKey;
    const r = Math.min(
      { primary: 7, secondary: 4.7, transit: 3.6, future: 4.5 }[role],
      Math.max(1.6, near * 0.44),
    );
    const ring = near > 26 ? r + 7 : r + 1.6;
    const name = esc(place.name);
    const neighbor = points.find(
      (p) =>
        p !== point && Math.abs(p.xy[1] - y) < 13 && Math.abs(p.xy[0] - x) > 10,
    );
    const side = neighbor ? (x < neighbor.xy[0] ? -1 : 1) : x > w / 2 ? -1 : 1;
    let ty = Math.max(14, y);
    while (!neighbor && used.some((v) => Math.abs(ty - v) < 23)) ty += 24;
    if (ty > h - 10) {
      ty = y - 24;
      while (!neighbor && used.some((v) => Math.abs(ty - v) < 23)) ty -= 24;
    }
    used.push(ty);
    const tx = x + side * (near < 26 ? 40 : 24);
    const max = side < 0 ? tx - 5 : w - tx - 5;
    labels += `<path d="M${x},${y}L${tx - side * 5},${ty}" stroke="${color}" opacity=".72"/><text x="${tx}" y="${ty + 5}" ${place.name.length * 8 > max ? `textLength="${max}" lengthAdjust="spacingAndGlyphs"` : ""} text-anchor="${side < 0 ? "end" : "start"}">${name}</text>`;
    pins += `<g transform="translate(${x} ${y})" stroke="${color}" fill="none"><circle class="ripple" r="${ring}"/><g class="pop"><circle r="${ring}" opacity=".72" stroke-dasharray="${role === "future" ? "3 3" : "none"}"/><circle r="${r}" fill="${role === "future" ? "#151921" : color}" stroke="${role === "future" ? color : "#11171c"}" stroke-width="1.3"/></g></g>`;
  }
  return `<svg width="${w}" height="${h}" viewBox="0 0 ${w} ${h}"><defs><linearGradient id="glass" x1="0" x2="95%" y2="65%"><stop stop-color="#f2faff" stop-opacity=".3"/><stop offset=".38" stop-color="#cfdef2" stop-opacity=".13"/><stop offset=".55" stop-color="#effaff" stop-opacity=".22"/><stop offset="1" stop-color="#adbed7" stop-opacity=".15"/></linearGradient></defs><path class="land" d="${shape}" stroke-linejoin="round" stroke="#eaf4ff" stroke-opacity=".7" fill="url(#glass)"/>${routes + labels + pins}</svg>`;
}
