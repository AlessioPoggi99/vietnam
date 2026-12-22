import { packing } from "./seed.ts";
import { linkify } from "./escape.ts";
import type { Change } from "./firebase.ts";
import { sorted, type Item, type Section, type Status } from "./model.ts";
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
  admin,
  save,
  feedback,
} from "./common.ts";
const marks = {
  yes: "✓",
  no: "×",
  maybe: "?",
  packed: icon("bag"),
  unset: "–",
};
type Choice = keyof typeof marks;
const labels: Record<Choice, string> = {
  yes: "Porto/Fatto",
  packed: "In valigia",
  no: "Non porto",
  maybe: "Da decidere",
  unset: "Non impostato",
};
function legend() {
  return (
    '<div class="legend">' +
    Object.entries(labels)
      .map(
        ([key, title]) =>
          `<span><i class="${key}">${marks[key as Choice]}</i>${title}</span>`,
      )
      .join("") +
    "</div>"
  );
}
export const checklist = `<section id="packing" hidden><div id="progress"></div><div class="filters">${["Tutti", "Da valutare", "Porto"].map((l, i) => `<button data-filter="${i}">${l}</button>`).join("")}</div>${legend()}<div id="groups"></div><div id="add"></div></section>`;
let filter = 0;
function choice(value?: Status): Choice {
  return value?.packed ? "packed" : (value?.value ?? "unset");
}
function active(id: string) {
  return sorted(state.items).filter(
    ([, v]) => v.sectionId === id && !v.archived,
  );
}
function form(id: string) {
  return `<form data-section="${esc(id)}" hidden><input aria-label="Nome ${id ? "elemento" : "sezione"}" placeholder="Nome ${id ? "elemento" : "sezione"}" required maxlength="100"><button class="primary">Aggiungi</button><button type="button" class="plain" aria-label="Annulla">${icon("close")}</button></form><button class="plain add">${icon("plus")} Aggiungi ${id ? "elemento" : "sezione"}</button>`;
}
function canRename(id: string, row: Section | Item) {
  const seeded = "sectionId" in row ? /^base-\d+-\d+$/ : /^base-\d+$/;
  return !row.archived && (can(row.createdBy) || seeded.test(id));
}
function itemName(id: string, name: string, editable: boolean) {
  const html = linkify(name);
  if (!editable) return html;
  const action = `data-item data-row="${esc(id)}"`;
  // Keep the edit control separate from any links in the item.
  if (html.includes("<a "))
    return `<div class="name linked"><span>${html}</span><button class="plain" ${action} aria-label="Gestisci ${esc(name)}">${icon("edit")}</button></div>`;
  return `<button class="plain name" ${action}>${html} ${icon("edit")}</button>`;
}
function section(id: string, row: Section) {
  const members = sorted(state.members);
  const edit = (k: string, name: string) =>
    `<button class="plain" data-row="${esc(k)}" aria-label="Gestisci ${esc(name)}">${icon("edit")}</button>`;
  const rows = active(id)
    .map(([k, item]) => {
      const own = state.statuses[k + "__" + uid]?.value;
      if (
        (filter === 1 && (own === "yes" || own === "no")) ||
        (filter === 2 && own !== "yes")
      )
        return "";
      return `<tr><th scope="row">${itemName(k, item.name, canRename(k, item))}</th>${members
        .map(([user, m]) => {
          const status = choice(state.statuses[k + "__" + user]);
          const title = esc(
            [m.displayName, item.name, labels[status]].join(", "),
          );
          const mark = `<i class="${status}">${marks[status]}</i>`;
          return `<td>${user === uid ? `<button class="plain cell" data-choice="${esc(k)}" aria-label="${title}">${mark}</button>` : `<span role="img" aria-label="${title}">${mark}</span>`}</td>`;
        })
        .join("")}</tr>`;
    })
    .join("");
  return `<div class="head"><h2>${linkify(row.name)}</h2>${canRename(id, row) ? edit(id, row.name) : ""}</div>
 <table aria-label="${esc(row.name)}"><thead><tr><th scope="col">Elemento</th>${members.map(([k, m]) => `<th scope="col" class="${k === uid ? "mine" : ""}">${esc(m.displayName)}${k === uid ? "<small>Tu</small>" : ""}</th>`).join("")}</tr></thead><tbody>${rows}</tbody></table>${rows ? "" : "<p>Nessun elemento</p>"}`;
}
const rendered = new WeakMap<Element, string>();
export function renderList() {
  const groups = $("#groups");
  const sections = sorted(state.sections).filter(([, s]) => !s.archived);
  const important = {
    label: esc(state.sections["base-0"]?.name ?? "Importanti"),
    decided: 0,
    total: 0,
  };
  const luggage = { label: "Bagaglio", decided: 0, total: 0 };
  let index = 0;
  const focus = document.activeElement as HTMLElement;
  const focusKey = focus?.dataset.choice ?? focus?.dataset.row;
  for (const [id, s] of sections) {
    // A rename must not move the original Importanti section into Bagaglio.
    const counter = id === "base-0" ? important : luggage;
    for (const [k] of active(id)) {
      counter.total++;
      if (["yes", "no"].includes(state.statuses[k + "__" + uid]?.value))
        counter.decided++;
    }
    let node = Array.from(groups.children).find(
      (el) => el.id === "group-" + id,
    );
    if (!node) {
      node = document.createElement("section");
      node.id = "group-" + id;
      node.className = "panel";
      node.innerHTML = "<div></div>" + form(id);
    }
    if (groups.children[index] !== node)
      groups.insertBefore(node, groups.children[index] ?? null);
    index++;
    const content = section(id, s);
    if (rendered.get(node) !== content) {
      node.firstElementChild!.innerHTML = content;
      rendered.set(node, content);
    }
  }
  while (groups.children.length > index) groups.lastElementChild!.remove();
  if (focusKey && !focus.isConnected && !dialog.open)
    groups
      .querySelector<HTMLElement>(
        "[data-" +
          (focus.dataset.choice ? "choice" : "row") +
          '="' +
          CSS.escape(focusKey) +
          '"]',
      )
      ?.focus({ preventScroll: true });
  $("#progress").innerHTML = [important, luggage]
    .map(
      ({ label, decided, total }) =>
        `<div><strong>${decided}<small> / ${total}</small></strong>${label}<progress aria-label="${label}, scelte decise" value="${decided}" max="${total || 1}"></progress></div>`,
    )
    .join("");
  document
    .querySelectorAll<HTMLElement>("[data-filter]")
    .forEach((b) =>
      b.setAttribute(
        "aria-pressed",
        String(Number(b.dataset.filter) === filter),
      ),
    );
}
function picker(k: string) {
  const item = state.items[k],
    id = k + "__" + uid;
  const current = choice(state.statuses[id]);
  modal(
    `<div class="head"><h2>${esc(item.name)}</h2>${close}</div><div id="picker">${Object.entries(
      labels,
    )
      .map(
        ([key, title]) =>
          `<button aria-pressed="${key === current}" data-value="${key}"><i class="${key}">${marks[key as Choice]}</i>${key === "unset" ? "Rimuovi scelta" : title}</button>`,
      )
      .join("")}</div>`,
  );
  $("#picker").onclick = (e) => {
    const b = (e.target as Element).closest("button");
    if (!b) return;
    const value = b.dataset.value as Choice;
    dialog.close();
    void save([
      {
        table: "statuses",
        id,
        data:
          value === "unset"
            ? null
            : {
                uid,
                itemId: k,
                updatedAt: db.stamp(),
                ...(value === "packed"
                  ? { value: "yes", packed: true }
                  : { value }),
              },
      },
    ]);
  };
}
function duplicate(sectionId: string, name: string, ignore = "") {
  return (sectionId ? active(sectionId) : sorted(state.sections)).some(
    ([k, r]) =>
      k !== ignore &&
      !r.archived &&
      r.name.toLocaleLowerCase("it") === name.toLocaleLowerCase("it"),
  );
}
function manage(id: string, item: boolean) {
  const row = item ? state.items[id] : state.sections[id];
  if (!row || !canRename(id, row)) return;
  const archiveButton = can(row.createdBy)
    ? '<button type="button" class="plain">Archivia</button>'
    : "";
  modal(
    `<div class="head"><h2>${item ? "Elemento" : "Sezione"}</h2>${close}</div><form id="edit"><label>Nome<input required maxlength="100" value="${esc(row.name)}"></label><div class="actions">${archiveButton}<button class="primary">Rinomina</button></div></form>`,
  );
  async function update(archive: boolean) {
    const name = $<HTMLInputElement>("#edit input").value.trim();
    if (
      !archive &&
      (!name || duplicate(item ? state.items[id].sectionId : "", name, id))
    )
      return feedback("Nome vuoto o già presente");
    if (
      !confirm(
        archive
          ? "Archiviare senza eliminare i dati?"
          : "Confermare il nuovo nome?",
      )
    )
      return;
    const change = archive ? { archived: true } : { name };
    const edit = $("#edit");
    if (
      (await save(
        [
          item
            ? { table: "items", id, data: { ...state.items[id], ...change } }
            : {
                table: "sections",
                id,
                data: { ...state.sections[id], ...change },
              },
        ],
        $<HTMLButtonElement>("#edit .primary"),
      )) &&
      edit.isConnected
    )
      dialog.close();
  }
  $("#edit").onsubmit = (e) => {
    e.preventDefault();
    void update(false);
  };
  dialog
    .querySelector("#edit .plain")
    ?.addEventListener("click", () => void update(true));
}
export function bindList() {
  filter = 0;
  $("#add").innerHTML = form("");
  $("#packing").onclick = (e) => {
    const b = (e.target as Element).closest("button");
    if (!b) return;
    const { choice, row, filter: f } = b.dataset;
    if (f !== undefined) {
      filter = Number(f);
      renderList();
    } else if (choice) picker(choice);
    else if (row) manage(row, b.hasAttribute("data-item"));
    else if (b.classList.contains("add")) {
      const form = b.previousElementSibling as HTMLFormElement;
      form.hidden = false;
      b.hidden = true;
      form.querySelector("input")!.focus();
    } else if (b.type === "button" && b.form) finish(b.form);
  };
  function finish(form: HTMLFormElement) {
    form.hidden = true;
    form.reset();
    const b = form.nextElementSibling as HTMLElement;
    b.hidden = false;
    b.focus({ preventScroll: true });
  }
  $("#packing").onsubmit = async (e) => {
    e.preventDefault();
    const form = e.target as HTMLFormElement,
      input = form.querySelector("input")!,
      sectionId = form.dataset.section!,
      name = input.value.trim();
    if (!name || duplicate(sectionId, name))
      return feedback("Nome vuoto o già presente");
    const order =
      (sectionId ? active(sectionId) : sorted(state.sections)).at(-1)?.[1]
        .order ?? 0;
    const data = {
        name,
        createdBy: uid,
        createdAt: db.stamp(),
        archived: false,
        order: order + 1,
      },
      id = crypto.randomUUID();
    input.readOnly = true;
    if (
      await save(
        [
          sectionId
            ? { table: "items", id, data: { ...data, sectionId } }
            : { table: "sections", id, data: { ...data, kind: "packing" } },
        ],
        form.querySelector("button")!,
      )
    )
      finish(form);
    input.readOnly = false;
  };
}
export async function initializeList(b: HTMLButtonElement) {
  if (!admin()) return;
  if (Object.keys(state.sections).length || Object.keys(state.items).length)
    return feedback("Lista già inizializzata");
  await save(initialChanges(uid, db.stamp()), b);
}
export function initialChanges(uid: string, stamp: unknown) {
  const changes: Change[] = [];
  const base = { createdBy: uid, createdAt: stamp, archived: false };
  packing.forEach(({ name, items }, order) => {
    // Keep existing seed IDs. The retired predeparture section used base-1.
    const sectionId = "base-" + (order === 0 ? 0 : order + 1);
    changes.push({
      id: sectionId,
      table: "sections",
      data: {
        ...base,
        order,
        name,
        kind: "packing",
      },
    });
    items.forEach((name, i) =>
      changes.push({
        id: sectionId + "-" + i,
        table: "items",
        data: { ...base, order: i, name, sectionId },
      }),
    );
  });
  return changes;
}
