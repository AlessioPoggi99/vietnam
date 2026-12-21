import { $, close, dialog, icon, modal } from "./common.ts";

interface InstallPrompt extends Event {
  prompt(): Promise<{ outcome: "accepted" | "dismissed" }>;
}

let installPrompt: InstallPrompt | undefined;
let installed = false;
const standalone = matchMedia("(display-mode: standalone)");

window.addEventListener("beforeinstallprompt", (event) => {
  event.preventDefault();
  installPrompt = event as InstallPrompt;
  updateInstall();
});
window.addEventListener("appinstalled", () => {
  installed = true;
  installPrompt = undefined;
  updateInstall();
});
standalone.addEventListener("change", updateInstall);

function updateInstall() {
  const panel = document.querySelector<HTMLElement>("#home-install");
  if (!panel || !dialog.open) return;
  const apple = navigator as Navigator & { standalone?: boolean };
  panel.hidden = installed || standalone.matches || !!apple.standalone;
  const button = $<HTMLButtonElement>("#add-home");
  const help = $("#install-help");
  if (panel.hidden) return;
  button.hidden = false;
  button.disabled = false;
  help.textContent = "";
  button.onclick = async () => {
    const request = installPrompt;
    if (request) {
      installPrompt = undefined;
      button.disabled = true;
      try {
        const result = await request.prompt();
        if (result?.outcome === "accepted" || installed) {
          installed = true;
          updateInstall();
          return;
        }
      } catch {
        // The browser may have withdrawn its one-shot installation prompt.
      }
    }
    if (!button.isConnected || !dialog.open || panel.hidden || installPrompt)
      return;
    button.hidden = true;
    help.textContent = instructions();
    help.focus();
  };
}

function instructions() {
  const ios =
    /iPhone|iPad|iPod/.test(navigator.userAgent) ||
    (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
  const android = /Android/.test(navigator.userAgent);
  const safari =
    "In Safari tocca Condividi, poi “Aggiungi alla schermata Home”. Attiva “Apri come app web” se disponibile.";
  const chrome =
    "Nel menu ⋮ di Chrome scegli “Installa app” o “Aggiungi a schermata Home”.";
  return ios
    ? safari
    : android
      ? chrome
      : "Nel menu del browser cerca “Installa app”. Su iPhone apri il sito in Safari e scegli Condividi → Aggiungi alla schermata Home.";
}

export function showGuide() {
  modal(`<section id="welcome" aria-labelledby="guide-title">
   <div class="head"><h2 id="guide-title">Come usare</h2>${close}</div>
   <div class="swipe-example" aria-hidden="true">
     <span>${icon("trip")}Viaggio</span>
     <i>${icon("left")}${icon("right")}</i>
     <span>${icon("list")}Checklist</span>
   </div>
   <p>Sul telefono fai swipe al centro dello schermo per muoverti tra le schermate.</p>
   <div id="home-install">
     <h3>Aggiungi alla schermata Home</h3>
     <p id="install-help" tabindex="-1" aria-live="polite"></p>
     <button class="primary" id="add-home">Aggiungi</button>
   </div>
 </section>`);
  updateInstall();
  $("#welcome .close").focus({ preventScroll: true });
}

export function firstAccess(uid: string) {
  // This device preference is independent of shared trip data.
  const key = "vietnam:guide:v1:" + uid;
  try {
    if (localStorage.getItem(key)) return;
    localStorage.setItem(key, "seen");
  } catch {
    // Storage can be blocked even in an authenticated session.
  }
  showGuide();
}
