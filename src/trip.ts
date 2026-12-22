import raw from "./assets/vietnam.geojson?raw";
import { linkify } from "./escape.ts";
import { dates, departureNote, west, type Day } from "./model.ts";
import { renderMap, modes, phases, stroke } from "./map.ts";
import {
  $,
  esc,
  icon,
  state,
  modal,
  close,
  dialog,
  uid,
  db,
  can,
  save,
} from "./common.ts";
const geo = JSON.parse(raw);
function map(
  el: HTMLElement,
  day: Day | undefined,
  places: typeof state.places,
) {
  el.innerHTML = renderMap(geo, el.clientWidth, el.clientHeight, day, places);
}
export const trip = `<section id="trip"><div id="map" aria-hidden="true"></div><div class="summary"><div id="details" aria-live="polite"></div><button id="notes">${icon("notes")} Note <span></span></button></div><div id="selector" role="group" aria-label="Seleziona giorno"></div></section>`;
let date = "",
  previous = 0;
const format = (n: number, short = false) =>
  new Date(2027, 0, n, 12).toLocaleDateString(
    "it-IT",
    short
      ? { weekday: "short" }
      : { weekday: "long", day: "numeric", month: "long" },
  );
function days() {
  const n = Number(date.slice(-2));
  const arrow = (direction: "left" | "right", label: string, target: number) =>
    `<button class="plain" aria-label="${label}" data-n="${target}" ${target < 9 || target > 26 ? "disabled" : ""}>${icon(direction)}</button>`;
  const selector = $("#selector"),
    focused = selector.contains(document.activeElement);
  const count =
    innerWidth < 360 ? 1 : innerWidth < 560 ? 2 : innerWidth < 760 ? 3 : 4;
  // A map resize or a Firestore snapshot need not replace the focused button.
  if (
    previous === n &&
    selector.querySelectorAll("div button").length === 2 * count + 1
  )
    return;
  selector.innerHTML =
    arrow("left", "Giorno precedente", n - 1) +
    "<div>" +
    Array.from({ length: 2 * count + 1 }, (_, i) => {
      const num = n - count + i;
      return `<button data-n="${num}" aria-label="${format(num)} 2027" ${num === n ? 'aria-current="date"' : ""} ${num < 9 || num > 26 ? "disabled" : ""}><small>${format(num, true)}</small>${num}</button>`;
    }).join("") +
    "</div>" +
    arrow("right", "Giorno successivo", n + 1);
  if (
    previous &&
    previous !== n &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches
  )
    document
      .querySelectorAll("#selector div button:not([aria-current])")
      .forEach((button) =>
        button.animate(
          [
            {
              transform: "translateX(" + Math.sign(n - previous) * 10 + "px)",
              opacity: 0.65,
            },
            { transform: "none", opacity: 1 },
          ],
          { duration: 200, easing: "ease-out" },
        ),
      );
  if (focused) $("#selector [aria-current]").focus({ preventScroll: true });
  previous = n;
}
function details(d: Day) {
  const role = {
    future: "destinazione futura",
    primary: "principale",
    secondary: "secondaria",
    transit: "transito",
  };
  const name = (key?: string) =>
    key === west ? "estero" : key ? esc(state.places[key]?.name ?? "") : "";
  const shown = new Map<string, string>();
  const ordered = d.legs.map((l) => {
    const phase = phases[l.phase];
    const mode = modes[l.mode][0];
    const overnight =
      l.overnight &&
      l.phase === "depart" &&
      (l.mode === "train" || l.mode === "bus")
        ? " notturno"
        : "";
    const text = mode + overnight + (phase ? " · " + phase : "");
    if (!shown.has(text))
      shown.set(
        text,
        `<span><svg width="22" height="8">${stroke(l, "M2 4H20")}</svg>${text}</span>`,
      );
    return [
      mode,
      l.label && esc(l.label.replace(/da confermare/gi, "").trim()),
      name(l.from),
      l.to && "verso " + name(l.to),
      l.overnight && "notturno",
      phase,
      !l.confirmed && "ipotesi",
    ]
      .filter(Boolean)
      .join(" ");
  });
  const stops = d.stops.map((s) => name(s.placeId) + " " + role[s.role]);
  // Older imported documents can still contain the former placeholder.
  const notice =
    d.uncertainty && !/da confermare/i.test(d.uncertainty)
      ? esc(d.uncertainty)
      : "";
  const activity = d.activity
    ? `<p class="activity">${esc(d.activity)}</p>`
    : "";
  return `<h2>${esc(d.label)}</h2>${activity}<div class="sr">${stops.join(", ")}. ${ordered.length ? "Collegamenti schematici. " + ordered.join(". ") : ""}</div><div class="legend" aria-hidden="true">${[...shown.values()].join("")}</div><small>${notice}</small>`;
}
export function renderTrip(value: string) {
  date = value;
  const d = state.days[date];
  $("#details").innerHTML =
    `<div class="date">${format(Number(date.slice(-2)))}</div>` +
    (d ? details(d) : "<h2>Itinerario non disponibile</h2>");
  $<HTMLButtonElement>("#notes").disabled = !d;
  map($("#map"), d, state.places);
  days();
  updateNotes();
}
export function bindTrip() {
  function go(n: number) {
    if (dates[n - 9]) location.hash = "viaggio/" + dates[n - 9];
  }
  $("#selector").onclick = (e) =>
    go(Number((e.target as Element).closest("button")?.dataset.n));
  $("#selector").onkeydown = (e) => {
    if (["ArrowRight", "ArrowLeft"].includes(e.key)) {
      e.preventDefault();
      go(previous + (e.key === "ArrowRight" ? 1 : -1));
    }
  };
  $("#notes").onclick = openNotes;
  let resizeFrame = 0;
  const observer = new ResizeObserver(() => {
    // Apply layout changes after the browser finishes delivering resize events.
    cancelAnimationFrame(resizeFrame);
    resizeFrame = requestAnimationFrame(() => {
      if ($("#trip").hidden) return;
      map($("#map"), state.days[date], state.places);
      days();
    });
  });
  observer.observe($("#map"));
  return () => {
    observer.disconnect();
    cancelAnimationFrame(resizeFrame);
    drafts.clear();
    previous = 0;
  };
}
const drafts = new Map<string, { text: string; id: string }>();
function openNotes() {
  const key = date;
  const draft = drafts.get(key) ?? { text: "", id: "" };
  modal(`<div class="head"><h2>Note · ${format(previous)}</h2>${close}</div>
 ${key === dates[0] ? '<article><small>Ale</small><p id="countdown" aria-live="polite"></p></article>' : ""}
 <div id="entries"></div>
 <form id="compose"><label for="note">Nota condivisa</label><textarea id="note" required maxlength="1000" rows="4"></textarea><div class="actions"><button type="button" class="plain">Annulla</button><button class="primary">Aggiungi</button></div></form>`);
  if (key === dates[0]) {
    const countdown = $("#countdown");
    const refresh = () => {
      const message = departureNote();
      if (countdown.textContent !== message) countdown.textContent = message;
    };
    refresh();
    const timer = window.setInterval(refresh, 60_000);
    dialog.addEventListener("close", () => clearInterval(timer), {
      once: true,
    });
  }
  const input = $<HTMLTextAreaElement>("#note"),
    submit = $<HTMLButtonElement>("#compose .primary");
  function fill(id = "", text = "") {
    draft.id = id;
    input.value = draft.text = text;
    input.setCustomValidity("");
    drafts.set(key, draft);
    submit.textContent = id ? "Salva" : "Aggiungi";
  }
  fill(draft.id, draft.text);
  input.oninput = () => {
    draft.text = input.value;
    input.setCustomValidity("");
  };
  $("#compose .plain").onclick = () => fill();
  $("#entries").onclick = (e) => {
    const b = (e.target as Element).closest("button");
    if (!b || submit.disabled) return;
    const id = b.dataset.id!,
      note = state.notes[id];
    if (b.hasAttribute("data-edit")) {
      if (!draft.text || confirm("Sostituire la bozza?")) {
        fill(id, note.text);
        input.focus();
      }
    } else if (confirm("Archiviare la nota?"))
      void save(
        [
          {
            id,
            table: "notes",
            data: { ...note, archived: true, updatedAt: db.stamp() },
          },
        ],
        b,
      ).then((ok) => {
        if (ok && draft.id === id) fill();
      });
  };
  $("#compose").onsubmit = async (e) => {
    e.preventDefault();
    const text = input.value.trim();
    if (!text) {
      input.setCustomValidity("Inserisci del testo");
      input.reportValidity();
      return;
    }
    const id = draft.id || crypto.randomUUID(),
      old = state.notes[id];
    if (draft.id && (!old || old.archived)) {
      input.setCustomValidity("Nota archiviata. Annulla la modifica.");
      input.reportValidity();
      return;
    }
    input.readOnly = true;
    const ok = await save(
      [
        {
          table: "notes",
          id,
          data: {
            ...(old ?? {
              authorUid: uid,
              date: key,
              createdAt: db.stamp(),
              archived: false,
            }),
            text,
            updatedAt: db.stamp(),
          },
        },
      ],
      submit,
    );
    input.readOnly = false;
    if (ok && input.isConnected) {
      fill();
      input.focus();
    } else if (ok && draft.text.trim() === text) drafts.delete(key);
  };
  updateNotes();
}
export function updateNotes() {
  const notes = Object.entries(state.notes)
    .filter(([, n]) => n.date === date && !n.archived)
    .sort(
      ([a, x], [b, y]) =>
        (x.createdAt?.seconds ?? Infinity) -
          (y.createdAt?.seconds ?? Infinity) || a.localeCompare(b),
    );
  const count = notes.length + Number(date === dates[0] && !!state.days[date]);
  $("#notes span").textContent = String(count);
  if (!dialog.open || !$("#entries")) return;
  $("#entries").innerHTML =
    notes
      .map(
        ([id, n]) =>
          `<article><small>${esc(state.members[n.authorUid]?.displayName ?? "")} · ${n.createdAt ? new Date(n.createdAt.seconds * 1000).toLocaleDateString("it-IT") : "In attesa"}</small><p>${linkify(n.text)}</p>${can(n.authorUid) ? `<button class="plain" data-edit data-id="${esc(id)}">Modifica</button><button class="plain" data-id="${esc(id)}">Archivia</button>` : ""}</article>`,
      )
      .join("") || (count ? "" : "<p>Nessuna nota per questo giorno.</p>");
}
