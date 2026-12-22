import test from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync, readdirSync } from "node:fs";
import {
  dates,
  departureNote,
  today,
  itinerary,
  sorted,
} from "../src/model.ts";
import { packing } from "../src/seed.ts";
test("18 date civili e limiti in Asia/Ho_Chi_Minh", () => {
  assert.equal(dates.length, 18);
  dates.forEach((v, i) =>
    assert.equal(v, "2027-01-" + String(i + 9).padStart(2, "0")),
  );
  for (const [at, n] of [
    ["2026-01-01", 0],
    ["2027-01-09T16:59:59Z", 0],
    ["2027-01-09T17:00:00Z", 1],
    ["2027-01-25T17:00:00Z", 17],
    ["2028-01-01", 17],
  ])
    assert.equal(today(new Date(at)), dates[n]);
});
test("nota di partenza a mezzanotte in Vietnam", () => {
  for (const [at, message] of [
    ["2026-12-22T12:00:00Z", "Mancano 18 giorni alla partenza! 🇻🇳"],
    ["2027-01-08T16:59:59Z", "Domani si parte! 🇻🇳"],
    ["2027-01-08T17:00:00Z", "Readyyy! 🇻🇳"],
    ["2027-01-09T16:59:59Z", "Readyyy! 🇻🇳"],
    ["2027-01-09T17:00:00Z", "Qui è iniziato tutto! 🇻🇳"],
  ])
    assert.equal(departureNote(new Date(at)), message);
});
test("categorie e ordine indipendente dalla lingua", () => {
  assert.equal(new Set(packing.map((s) => s.name)).size, packing.length);
  assert.equal(packing[0].name, "Importanti");
  assert.equal(packing[1].name, "Elettronica");
  for (const { items } of packing) {
    assert.ok(items.length > 0);
    assert.equal(new Set(items).size, items.length);
    for (const item of items) assert.ok(item.trim() && item.length <= 100);
  }
  assert.deepEqual(
    sorted({ b: { order: 1 }, a: { order: 1 }, z: { order: 0 } }).map(
      ([k]) => k,
    ),
    ["z", "a", "b"],
  );
});
test("geometria pubblica", () => {
  const data = JSON.parse(readFileSync("src/assets/vietnam.geojson"));
  assert.equal(data.type, "MultiPolygon");
  assert.equal(data.coordinates.length, 8);
  for (const ring of data.coordinates.flat()) {
    assert.deepEqual(ring[0], ring.at(-1));
    for (const [x, y] of ring) assert.ok(x > 102 && x < 110 && y > 8 && y < 24);
  }
});
const fixture = {
  places: { a: { name: "A", lon: 105, lat: 18, colorKey: "#99c6ff" } },
  days: dates.map((date) => ({
    date,
    label: "A",
    stops: [{ placeId: "a", role: "primary" }],
    legs: [],
  })),
};
test("validazione import e rifiuto dati incompleti o incoerenti", () => {
  itinerary.parse(fixture);
  const withActivity = structuredClone(fixture);
  withActivity.days[0].activity = "A".repeat(48);
  itinerary.parse(withActivity);
  for (const invalidate of [
    (x) => (x.days[0].activity = "   "),
    (x) => (x.days[0].activity = "A".repeat(49)),
    (x) => (x.days[0].activity = 5),
    (x) => x.days.pop(),
    (x) => x.days.reverse(),
    (x) => (x.days[0].date = dates[1]),
    (x) => (x.places.a.lat = 106),
    (x) => (x.places.a.lon = 10),
    (x) => (x.places.a.colorKey = "red"),
    (x) => (x.days[0].extra = 0),
    (x) => (x.days[0].stops[0].role = "invalid"),
    (x) => (x.days[0].stops[0].placeId = "b"),
    (x) =>
      x.days[0].legs.push({
        mode: "flight",
        phase: "depart",
        journey: "abc",
        overnight: true,
        from: "external-west",
        to: "a",
        confirmed: true,
      }),
  ]) {
    const copy = structuredClone(fixture);
    invalidate(copy);
    assert.equal(itinerary.safeParse(copy).success, false);
  }
});
const file = "itinerary.seed.json";
test(
  "itinerario locale e isolamento del bundle",
  { skip: !existsSync(file) },
  () => {
    const input = itinerary.parse(JSON.parse(readFileSync(file)));
    const legs = input.days.flatMap((d) => d.legs);
    assert.ok(legs.some((l) => l.mode === "unknown"));
    for (const d of input.days)
      for (const l of d.legs) {
        if (l.phase === "depart")
          assert.ok(
            input.days[dates.indexOf(d.date) + 1].legs.some(
              (a) => a.journey === l.journey && a.phase === "arrive",
            ),
          );
        if (!l.to || !l.from) assert.ok(!l.confirmed && l.label);
      }
    if (existsSync("dist/assets")) {
      const bundle = readdirSync("dist/assets")
        .map((file) => readFileSync("dist/assets/" + file, "utf8"))
        .join("");
      for (const p of Object.values(input.places))
        assert.equal(bundle.includes(p.name), false);
      for (const l of legs.filter((l) => l.mode === "flight"))
        assert.equal(bundle.includes(l.label), false);
      assert.doesNotMatch(
        bundle,
        /demo-vietnam|demo-user|Punto A|Apri demo|127\.0\.0\.1|itinerary\.seed/,
      );
    }
  },
);
import { renderMap } from "../src/map.ts";
import { esc, linkify } from "../src/escape.ts";
test("escaping del testo utente", () =>
  assert.equal(esc('<img src="x">&'), "&lt;img src=&quot;x&quot;&gt;&amp;"));
test("link nelle note e nelle voci, parentesi e punteggiatura", () => {
  const text =
    "Modulo (https://example.org/a_(b)?x=1&y=2).\nVedi www.example.net, http://example.it!";
  const html = linkify(text);
  assert.equal(html.replace(/<[^>]+>/g, ""), esc(text));
  assert.deepEqual(
    [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1]),
    [
      "https://example.org/a_(b)?x=1&amp;y=2",
      "https://www.example.net/",
      "http://example.it/",
    ],
  );
  assert.equal(
    (html.match(/target="_blank" rel="noopener noreferrer"/g) ?? []).length,
    3,
  );
});
test("i link non attivano HTML, credenziali o protocolli non web", () => {
  const text =
    "<img src=x> javascript:alert(1) data:text/html,test https://user:pass@example.org https://";
  assert.equal(linkify(text), esc(text));
  const html = linkify('https://example.org/" onclick="alert(1)"><script>');
  assert.doesNotMatch(html, /<script>| onclick="/);
});
test("SVG a dimensioni reali, sagoma stabile e sole tratte disegnabili", () => {
  const geo = JSON.parse(readFileSync("src/assets/vietnam.geojson"));
  const { days, places } = existsSync(file)
    ? itinerary.parse(JSON.parse(readFileSync(file)))
    : fixture;
  for (const [w, h] of [
    [296, 270],
    [351, 345],
    [366, 510],
    [406, 600],
    [744, 680],
    [820, 270],
    [1000, 410],
    [1156, 575],
  ]) {
    const land = renderMap(geo, w, h, undefined, places).match(
      /class="land" d="([^"]+)"/,
    )[1];
    for (const point of land.matchAll(/([\d.]+),([\d.]+)/g)) {
      assert.ok(
        +point[1] > 0 && +point[1] < w && +point[2] > 0 && +point[2] < h,
      );
    }
    for (const day of days) {
      const svg = renderMap(geo, w, h, day, places);
      assert.ok(svg.includes(land));
      assert.doesNotMatch(svg, /NaN|undefined|Infinity/);
      assert.equal([...svg.matchAll(/class="pop"/g)].length, day.stops.length);
      assert.equal(
        [...svg.matchAll(/class="draw"/g)].length,
        day.legs.filter((l) => l.from && l.to).length,
      );
      for (const label of svg.matchAll(/<text x="([\d.]+)" y="([\d.]+)"/g))
        assert.ok(
          +label[1] > 0 && +label[1] < w && +label[2] > 0 && +label[2] < h,
        );
    }
  }
});

import { loginAddress } from "../src/model.ts";
test("accesso con pseudonimo o indirizzo completo", () => {
  assert.equal(loginAddress(" Sole7 "), "sole7@example.invalid");
  assert.equal(loginAddress("sole7@example.invalid"), "sole7@example.invalid");
  assert.equal(loginAddress(" alias@example.org "), "alias@example.org");
});

import { webConfig } from "../src/web-config.ts";
test("configurazione statica e variabili Vite sono alternative complete", async () => {
  const example = JSON.parse(readFileSync("public/firebase-config.json"));
  const full = Object.fromEntries(Object.keys(example).map((k) => [k, "test"]));
  assert.deepEqual(await webConfig(full, async () => assert.fail()), full);
  assert.deepEqual(await webConfig(example, async () => full), full);
  await assert.rejects(
    webConfig(example, async () => example),
    /config/,
  );
  await assert.rejects(
    webConfig({ ...example, apiKey: "partial" }, async () => full),
    /config/,
  );
  await assert.rejects(
    webConfig(example, async () => ({ ...full, private_key: "forbidden" })),
    /config/,
  );
});

import { swipeAction } from "../src/swipe.ts";
test("swipe touch bidirezionale, rimbalzo, soglia e scroll verticale", () => {
  for (const width of [320, 375, 390, 430, 768, 1024]) {
    assert.equal(swipeAction(false, -110, 10, width), "checklist");
    assert.equal(swipeAction(true, 110, 10, width), "trip");
    assert.equal(swipeAction(true, -110, 10, width), "bounce");
    assert.equal(swipeAction(false, 110, 10, width), "bounce");
    assert.equal(swipeAction(true, -35, 1, width), "cancel");
    assert.equal(swipeAction(false, -100, 95, width), "cancel");
  }
});
test("un solo treno notturno fra due punti, senza icona né stazioni inventate", () => {
  const geo = JSON.parse(readFileSync("src/assets/vietnam.geojson"));
  const places = {
    ...fixture.places,
    b: { ...fixture.places.a, lon: 107, lat: 16 },
  };
  const data = structuredClone(fixture);
  data.places = places;
  for (const [index, phase] of ["depart", "arrive"].entries()) {
    const leg = {
      mode: "train",
      confirmed: false,
      overnight: true,
      journey: "night",
      phase,
      from: "a",
      to: "b",
      label: "Partenza possibile",
    };
    data.days[index].legs = [leg];
    const svg = renderMap(geo, 296, 270, data.days[index], places);
    assert.equal(svg.match(/class="draw"/g)?.length, 1);
    assert.doesNotMatch(svg, /<rect|data-train/);
    assert.match(svg, /stroke="#c4a5ff"/);
    const missing = renderMap(
      geo,
      296,
      270,
      { ...data.days[index], legs: [{ ...leg, from: undefined }] },
      places,
    );
    assert.doesNotMatch(missing, /class="draw"|data-train/);
  }
  itinerary.parse(data);
  if (existsSync(file)) {
    const input = itinerary.parse(JSON.parse(readFileSync(file)));
    const trains = input.days.flatMap((d) =>
      d.legs.filter((l) => l.mode === "train"),
    );
    assert.equal(trains.length, 2);
    assert.equal(trains[0].journey, trains[1].journey);
    assert.ok(trains[0].from && trains[0].to);
    assert.doesNotMatch(
      JSON.stringify(input),
      /da confermare|tratte indicative/i,
    );
  }
});

test("manifest standalone, tema scuro e icone sotto il percorso Pages", () => {
  const base = new URL("https://example.invalid/vietnam/");
  const html = readFileSync("index.html", "utf8").replace(/\s+/g, " ");
  const link = html.match(/rel="manifest" href="([^"]+)"/)[1];
  const manifestURL = new URL(link, base);
  const manifest = JSON.parse(readFileSync("public/" + link, "utf8"));
  assert.equal(manifest.display, "standalone");
  assert.equal(new URL(manifest.start_url, manifestURL).href, base.href);
  assert.equal(new URL(manifest.scope, manifestURL).href, base.href);
  assert.equal(manifest.theme_color, "#090a0c");
  assert.ok(
    html.includes('name="theme-color" content="' + manifest.theme_color + '"'),
  );
  const checkPNG = (src, size) => {
    const data = readFileSync("public/" + src);
    assert.equal(data.toString("hex", 0, 8), "89504e470d0a1a0a");
    assert.equal(data.readUInt32BE(16), size);
    assert.equal(data.readUInt32BE(20), size);
  };
  for (const [size, purpose] of [
    [192, "any"],
    [512, "any"],
    [512, "maskable"],
  ]) {
    const icon = manifest.icons.find(
      (icon) => icon.sizes === size + "x" + size && icon.purpose === purpose,
    );
    assert.ok(new URL(icon.src, manifestURL).href.startsWith(base.href));
    checkPNG(icon.src, size);
  }
  checkPNG(html.match(/rel="apple-touch-icon"[^>]*href="([^"]+)"/)[1], 180);
  checkPNG(
    html.match(/rel="icon" type="image\/png"[^>]*href="([^"]+)"/)[1],
    32,
  );
});
