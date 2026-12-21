import { provision } from "./emulator.mjs";
const users = await provision();
console.table(
  users.slice(0, 3).map(({ email, password }) => ({ email, password })),
);
console.log(
  "Solo emulatori. Avvia Vite con VITE_FIREBASE_EMULATORS=true. Ctrl+C per terminare.",
);
setInterval(() => {}, 60000);
