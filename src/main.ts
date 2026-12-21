import { firstAccess, showGuide } from "./welcome.ts";
import { bindSwipe } from "./swipe.ts";
import "./styles.css";
import { connect, demo, local, type Store, type Change } from "./firebase.ts";
import {
  loginAddress,
  empty,
  dates,
  today,
  itinerary,
  type State,
  type Table,
} from "./model.ts";
import { bindTrip, trip, renderTrip, updateNotes } from "./trip.ts";
import {
  bindList,
  checklist,
  renderList,
  initializeList,
} from "./checklist.ts";
import {
  $,
  brand,
  icon,
  esc,
  modal,
  close,
  dialog,
  state,
  uid,
  init,
  admin,
  network,
  cached,
  feedback,
  save,
} from "./common.ts";
const app = $("#app");
const screen = (content: string) => {
  app.innerHTML = `<section class="login panel">${brand}${content}</section>`;
};
function login(db: Store) {
  if (demo) {
    screen(
      '<p>Anteprima locale con dati di esempio. Le modifiche durano fino alla chiusura o al ricaricamento.</p><button class="primary">Apri demo</button>',
    );
    $(".login button").onclick = () => void db.login("", "");
    return;
  }
  screen(
    `<p>Inserisci il nome utente e la password che hai ricevuto.</p><form><label>Nome utente<input autocomplete="username" autocapitalize="none" spellcheck="false" required></label><label>Password<input autocomplete="current-password" type="password" required></label><button class="primary">Accedi</button></form><small>${local ? "Ambiente locale · Emulatori" : ""}</small>`,
  );
  $("form").onsubmit = async (e) => {
    e.preventDefault();
    const [username, password] = document.querySelectorAll("input"),
      b = $<HTMLButtonElement>("form button");
    b.disabled = true;
    try {
      await db.login(loginAddress(username.value), password.value);
    } catch {
      feedback("Accesso non riuscito. Verifica credenziali e connessione.");
    } finally {
      b.disabled = false;
    }
  };
}
function account(db: Store) {
  modal(
    `<div class="head"><h2>Account</h2>${close}</div><div class="stack">${admin() ? `<button id="import">Importa itinerario</button><input hidden type="file" accept=".json"><button id="seed">Inizializza checklist</button>` : ""}<button id="guide">Guida e installazione</button><button id="exit">Esci</button></div>`,
  );
  $("#guide").onclick = showGuide;
  $("#exit").onclick = () =>
    void db.logout().catch(() => feedback("Uscita non riuscita"));
  if (!admin()) return;
  const input = $<HTMLInputElement>("dialog input");
  $("#seed").onclick = () => {
    if (confirm("Creare la checklist iniziale solo se vuota?"))
      void initializeList($<HTMLButtonElement>("#seed"));
  };
  const button = $<HTMLButtonElement>("#import");
  button.onclick = () => input.click();
  input.onchange = async () => {
    const file = input.files?.[0];
    input.value = "";
    if (!file) return;
    try {
      if (file.size > 150000) throw Error();
      const data = itinerary.parse(JSON.parse(await file.text()));
      if (!input.isConnected || !dialog.open) return;
      if (!admin()) return;
      if (!demo && (cached.size || !navigator.onLine))
        return feedback("Attendi la sincronizzazione prima di importare");
      const days = Object.values(state.days).sort((a, b) =>
        a.date.localeCompare(b.date),
      );
      if (
        !confirm(
          "Importare 18 giornate? Prima della sostituzione verrà scaricata una copia dei dati esistenti.",
        )
      )
        return;
      if (days.length || Object.keys(state.places).length) {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(
          new Blob([JSON.stringify({ places: state.places, days }, null, 2)], {
            type: "application/json",
          }),
        );
        link.download = "itinerary.backup." + Date.now() + ".json";
        link.click();
        setTimeout(() => URL.revokeObjectURL(link.href), 30000);
      }
      const changes: Change[] = [];
      for (const [id, p] of Object.entries(data.places))
        changes.push({ id, table: "places", data: p });
      for (const d of data.days)
        changes.push({ id: d.date, table: "days", data: d });
      if (await save(changes, button)) feedback("18 giornate importate");
    } catch {
      feedback(
        "Importazione annullata. Verifica schema, date e riferimenti del JSON.",
      );
    }
  };
}
function mount(db: Store) {
  app.innerHTML = `${demo ? "<small>Demo locale · Dati in memoria</small>" : local ? "<small>Ambiente locale · Emulatori</small>" : ""}<header>${brand}<nav><a href="#viaggio">${icon("trip")}Viaggio</a><a href="#checklist">${icon("list")}Checklist</a></nav><button id="account"></button></header>${trip + checklist}`;
  $("#account").onclick = () => account(db);
  let selected =
    location.hash === "#checklist" ? (sessionStorage.getItem("day") ?? "") : "";
  if (!dates.includes(selected)) selected = today();
  const unbind = bindTrip();
  bindList();
  let listScroll = 0;
  let swipeDirection = 0;
  const removeSwipe = bindSwipe(app, (page) => {
    swipeDirection = page === "checklist" ? 1 : -1;
    location.hash = page === "checklist" ? "checklist" : "viaggio/" + selected;
  });
  function route() {
    dialog.close();
    const list = location.hash === "#checklist";
    const day = location.hash.replace(/^#viaggio\//, "");
    if (dates.includes(day)) selected = day;
    sessionStorage.setItem("day", selected);
    const href = "#viaggio/" + selected;
    if (!list && location.hash !== href) history.replaceState(null, "", href);
    const links = document.querySelectorAll("nav a");
    links[0].setAttribute("href", href);
    links.forEach((a, i) =>
      i === Number(list)
        ? a.setAttribute("aria-current", "page")
        : a.removeAttribute("aria-current"),
    );
    const changing = list !== $("#trip").hidden;
    if (changing && !list) listScroll = scrollY;
    $("#trip").hidden = list;
    $("#packing").hidden = !list;
    if (list) renderList();
    else renderTrip(selected);
    if (changing) window.scrollTo(0, list ? listScroll : 0);
    if (
      swipeDirection &&
      !matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      $(list ? "#packing" : "#trip").animate(
        [
          { translate: swipeDirection * 56 + "px", opacity: 0.55 },
          { translate: "0px", opacity: 1 },
        ],
        { duration: 190, easing: "ease-out" },
      );
    }
    swipeDirection = 0;
  }
  window.onhashchange = route;
  route();
  firstAccess(uid);
  return {
    update(table: Table) {
      const name = state.members[uid].displayName;
      $("#account").innerHTML =
        `<span>${esc(name.slice(0, 1).toUpperCase())}</span>`;
      $("#account").setAttribute("aria-label", "Account");
      if (
        !$("#packing").hidden &&
        ["members", "sections", "items", "statuses"].includes(table)
      )
        renderList();
      if (!$("#trip").hidden) {
        if (table === "days" || table === "places") renderTrip(selected);
        else if (table === "notes" || table === "members") updateNotes();
      }
    },
    stop() {
      window.onhashchange = null;
      removeSwipe();
      unbind();
    },
  };
}
async function start() {
  screen("<p>Connessione…</p>");
  const db = await connect();
  let cleanup = () => {},
    generation = 0;
  db.session(async (id) => {
    const current = ++generation;
    cleanup();
    dialog.close();
    document.body.append($("#feedback"));
    dialog.replaceChildren();
    Object.assign(state, empty());
    cached.clear();
    feedback("", 0);
    init(id ?? "", db);
    if (!id) return login(db);
    screen("<p>Verifica accesso…</p>");
    let view: ReturnType<typeof mount> | undefined;
    const listeners: (() => void)[] = [];
    cleanup = () => {
      listeners.forEach((stop) => stop());
      view?.stop();
    };
    function deny() {
      if (current !== generation) return;
      generation++;
      cleanup();
      dialog.close();
      document.body.append($("#feedback"));
      dialog.replaceChildren();
      Object.assign(state, empty());
      cached.clear();
      network();
      screen(
        "<p>Accesso non disponibile. Verifica connessione e autorizzazioni.</p><button>Esci</button>",
      );
      $(".login button").onclick = () => void db.logout();
    }
    try {
      const allowed = await db.authorized(id);
      if (current !== generation) return;
      if (!allowed) return deny();
      const ready = new Set<Table>();
      const watch = <K extends Table>(table: K) => {
        listeners.push(
          db.watch(
            table,
            (rows: State[K], fromCache) => {
              if (current !== generation) return;
              if (fromCache) cached.add(table);
              else {
                cached.delete(table);
                ready.add(table);
              }
              network();
              state[table] = rows;
              if (ready.size !== Object.keys(state).length) return;
              if (!state.members[id] || Object.keys(state.members).length !== 3)
                return deny();
              view ??= mount(db);
              view.update(table);
            },
            deny,
          ),
        );
      };
      for (const table of Object.keys(state) as Table[]) watch(table);
    } catch {
      deny();
    }
  });
}
start().catch((e) =>
  screen(
    "<p>" +
      (e.message === "config"
        ? "Configurazione Firebase mancante."
        : "Connessione a Firebase non riuscita.") +
      '</p><button onclick="location.reload()">Riprova</button>',
  ),
);
