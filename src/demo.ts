import type { Store } from "./firebase.ts";
import { dates, empty, type Table } from "./model.ts";
import { initialChanges } from "./checklist.ts";

// Isolated Vite demo. No Firebase instance, storage or automatic private file access.
export function preview(): Store {
  const data = empty();
  const user = "demo-user";
  data.members = {
    [user]: { displayName: "Ada", role: "admin", order: 0 },
    beta: { displayName: "Bruno", role: "member", order: 1 },
    gamma: { displayName: "Carla", role: "member", order: 2 },
  };
  data.places = {
    a: { name: "Punto A", lon: 104.5, lat: 22, colorKey: "#99c6ff" },
    b: { name: "Punto B", lon: 108, lat: 13, colorKey: "#82debb" },
  };
  dates.forEach((date, i) => {
    const pair = i % 2 === 0;
    data.days[date] = {
      date,
      label: pair ? "Punto A → Punto B" : "Punto B",
      stops: pair
        ? [
            { placeId: "a", role: "secondary" },
            { placeId: "b", role: "primary" },
          ]
        : [{ placeId: "b", role: "primary" }],
      legs: pair
        ? [
            {
              from: "a",
              to: "b",
              mode: i % 4 ? "bus" : "flight",
              phase: "sameDay",
              confirmed: true,
              overnight: false,
            },
          ]
        : [],
    };
  });
  let session: (uid: string | null) => void = () => {};
  const subscriptions = new Map<Table, () => void>();
  const store: Store = {
    session(cb) {
      session = cb;
      cb(null);
    },
    async login() {
      session(user);
    },
    async logout() {
      location.reload();
    },
    async authorized(id) {
      return id === user;
    },
    watch(table, receive) {
      const emit = () => receive(structuredClone(data[table]), false);
      subscriptions.set(table, emit);
      emit();
      return () => subscriptions.delete(table);
    },
    async save(changes) {
      for (const { table, id, data: record } of changes) {
        if (record) Object.assign(data[table], { [id]: record });
        else delete data[table][id];
      }
      for (const table of new Set(changes.map((c) => c.table)))
        subscriptions.get(table)?.();
    },
    stamp: () => ({ seconds: Math.floor(Date.now() / 1000) }),
  };
  void store.save(initialChanges(user, store.stamp()));
  return store;
}
