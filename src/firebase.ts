import { webConfig } from "./web-config.ts";
import type { State, Table, Data } from "./model.ts";
export type Change = {
  [K in Table]: { table: K; id: string; data: Data[K] | null };
}[Table];
export interface Store {
  login(email: string, password: string): Promise<unknown>;
  logout(): Promise<void>;
  session(cb: (uid: string | null) => void): void;
  authorized(uid: string): Promise<boolean>;
  watch<K extends Table>(
    table: K,
    receive: (rows: State[K], cached: boolean) => void,
    failed: () => void,
  ): () => void;
  save(changes: Change[]): Promise<void>;
  stamp(): { seconds: number };
}
interface Snapshot {
  docs: { id: string; data(): unknown }[];
  metadata: { fromCache: boolean };
}
interface Batch {
  set(ref: unknown, data: unknown): void;
  delete(ref: unknown): void;
  commit(): Promise<void>;
}
interface Firestore {
  getFirestore(app: unknown): unknown;
  connectFirestoreEmulator(db: unknown, host: string, port: number): void;
  doc(db: unknown, path: string, id: string): unknown;
  collection(db: unknown, path: string): unknown;
  getDocFromServer(ref: unknown): Promise<{ exists(): boolean }>;
  onSnapshot(
    ref: unknown,
    options: { includeMetadataChanges: boolean },
    cb: (s: Snapshot) => void,
    fail: () => void,
  ): () => void;
  writeBatch(db: unknown): Batch;
  serverTimestamp(): unknown;
}
interface Auth {
  getAuth(app: unknown): unknown;
  connectAuthEmulator(
    auth: unknown,
    url: string,
    options: { disableWarnings: boolean },
  ): void;
  signInWithEmailAndPassword(
    auth: unknown,
    email: string,
    password: string,
  ): Promise<unknown>;
  signOut(auth: unknown): Promise<void>;
  onAuthStateChanged(
    auth: unknown,
    cb: (user: { uid: string } | null) => void,
  ): void;
}
export const demo = import.meta.env.DEV && import.meta.env.MODE === "demo";
export const local =
  import.meta.env.DEV && import.meta.env.VITE_FIREBASE_EMULATORS === "true";
export async function connect(): Promise<Store> {
  if (import.meta.env.DEV && demo) return (await import("./demo.ts")).preview();
  const environment = local
    ? {
        projectId: "demo-vietnam",
        apiKey: "demo",
        appId: "demo",
        authDomain: "localhost",
      }
    : {
        apiKey: import.meta.env.VITE_FIREBASE_API_KEY,
        authDomain: import.meta.env.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: import.meta.env.VITE_FIREBASE_PROJECT_ID,
        appId: import.meta.env.VITE_FIREBASE_APP_ID,
      };
  const config = await webConfig(environment, async () => {
    const response = await fetch("./firebase-config.json", {
      cache: "no-store",
    });
    if (!response.ok) throw Error("config");
    return response.json();
  });
  const url = "https://www.gstatic.com/firebasejs/13.5.1/firebase-";
  const load = (module: string): Promise<unknown> =>
    import(/* @vite-ignore */ url + module + ".js");
  const [core, auth, fs] = (await Promise.all([
    load("app"),
    load("auth"),
    load("firestore"),
  ])) as [{ initializeApp(config: object): unknown }, Auth, Firestore];
  const app = core.initializeApp(config),
    a = auth.getAuth(app),
    db = fs.getFirestore(app);
  if (local) {
    auth.connectAuthEmulator(a, "http://127.0.0.1:9099", {
      disableWarnings: true,
    });
    fs.connectFirestoreEmulator(db, "127.0.0.1", 8080);
  }
  const path = (table: Table) => "trips/vietnam/" + table;
  return {
    login: (email, password) =>
      auth.signInWithEmailAndPassword(a, email + "@example.invalid", password),
    logout: () => auth.signOut(a),
    session: (cb) => auth.onAuthStateChanged(a, (u) => cb(u?.uid ?? null)),
    authorized: async (uid) =>
      (await fs.getDocFromServer(fs.doc(db, path("members"), uid))).exists(),
    watch(table, receive, failed) {
      return fs.onSnapshot(
        fs.collection(db, path(table)),
        { includeMetadataChanges: true },
        (s) => {
          receive(
            Object.fromEntries(
              s.docs.map((d) => [d.id, d.data()]),
            ) as State[typeof table],
            s.metadata.fromCache,
          );
        },
        failed,
      );
    },
    save(changes) {
      const batch = fs.writeBatch(db);
      for (const { table, id, data } of changes) {
        const ref = fs.doc(db, path(table), id);
        if (data) batch.set(ref, data);
        else batch.delete(ref);
      }
      return batch.commit();
    },
    stamp: () => fs.serverTimestamp() as { seconds: number },
  };
}
