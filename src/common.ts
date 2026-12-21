import type { Change, Store } from "./firebase.ts";
import { empty, type State } from "./model.ts";
export const $ = <T extends HTMLElement = HTMLElement>(selector: string) =>
  document.querySelector<T>(selector)!;
export const dialog = $<HTMLDialogElement>("dialog");
export { esc } from "./escape.ts";
const paths = {
  trip: "M9 18 3 21V6l6-3 6 3 6-3v15l-6 3-6-3Zm0 0V3m6 3v15",
  list: "M9 6h12M9 12h12M9 18h12M2 5l2 2 3-4M2 12l2 2 3-4M2 19l2 2 3-4",
  notes: "M4 4h16v11l-5 5H4zM15 20v-5h5M8 9h8M8 13h3",
  bag: "M5 6h14v14H5zM9 6V3h6v3M9 10v6m6-6v6M8 21v1m8-1v1",
  left: "M15 6l-6 6 6 6",
  right: "M9 6l6 6-6 6",
  close: "M6 6l12 12M18 6 6 18",
  edit: "M4 16 16 4l4 4L8 20H4zM13 7l4 4",
  plus: "M5 12h14M12 5v14",
  mark: "M2 4l10 17L22 4 12 10 2 4Zm10 6v11",
};
export const icon = (k: keyof typeof paths) =>
  `<svg aria-hidden="true" width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round"><path d="${paths[k]}"/></svg>`;
export const brand =
  '<h1 aria-label="Vietnam">' + icon("mark") + "<span>Vietnam</span></h1>";
export const close = `<button class="plain close" aria-label="Chiudi">${icon("close")}</button>`;
export function modal(content: string) {
  document.body.append($("#feedback"));
  dialog.innerHTML = content;
  if (!dialog.open) dialog.showModal();
  network();
  dialog
    .querySelector<HTMLElement>(".close")
    ?.addEventListener("click", () => dialog.close());
}
dialog.onclick = (e) => {
  if (e.target === dialog) {
    const b = dialog.getBoundingClientRect();
    if (
      e.clientX < b.left ||
      e.clientX > b.right ||
      e.clientY < b.top ||
      e.clientY > b.bottom
    )
      dialog.close();
  }
};
export const state: State = empty();
export let uid = "",
  db: Store;
export function init(id: string, store: Store) {
  uid = id;
  db = store;
}
export const admin = () => state.members[uid]?.role === "admin";
export const can = (author: string) => author === uid || admin();
let timer = 0,
  pending = 0,
  message = "";
export const cached = new Set<string>();
export function feedback(msg = "", ms = 3600) {
  clearTimeout(timer);
  message = msg;
  network();
  if (ms) timer = window.setTimeout(() => feedback("", 0), ms);
}
export function network() {
  const box = $("#feedback");
  if (dialog.open) dialog.append(box);
  else document.body.append(box);
  box.textContent = [
    !navigator.onLine || cached.size ? "Connessione assente o in attesa" : "",
    pending ? "Salvataggio in attesa…" : "",
    message,
  ]
    .filter(Boolean)
    .join(" · ");
}
window.addEventListener("online", network);
window.addEventListener("offline", network);
dialog.addEventListener("close", network);
export async function save(changes: Change[], button?: HTMLButtonElement) {
  const owner = uid;
  if (button?.disabled) return false;
  if (button) button.disabled = true;
  pending++;
  feedback("", 0);
  try {
    await db.save(changes);
    if (uid !== owner) return false;
    feedback("Salvato", 1600);
    return true;
  } catch {
    if (uid === owner) feedback("Salvataggio non riuscito. Riprova.");
    return false;
  } finally {
    pending--;
    network();
    if (button) button.disabled = false;
  }
}
