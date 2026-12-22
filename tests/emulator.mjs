import { randomUUID } from "node:crypto";
import assert from "node:assert/strict";
import { dates } from "../src/model.ts";
const project = "demo-vietnam";
const root = "projects/" + project + "/databases/(default)/documents";
const rest = "http://127.0.0.1:8080/v1/" + root;
const auth =
  "http://127.0.0.1:9099/identitytoolkit.googleapis.com/v1/accounts:signUp?key=demo";
const prefix = "/trips/vietnam/";
export const stamp = Symbol("server");
function field(value) {
  if (Array.isArray(value)) return { arrayValue: { values: value.map(field) } };
  if (typeof value === "object")
    return {
      mapValue: {
        fields: Object.fromEntries(
          Object.entries(value)
            .filter(([, v]) => v !== stamp)
            .map(([k, v]) => [k, field(v)]),
        ),
      },
    };
  if (typeof value === "number")
    return Number.isInteger(value)
      ? { integerValue: String(value) }
      : { doubleValue: value };
  return typeof value === "string"
    ? { stringValue: value }
    : { booleanValue: value };
}
export async function write(token, rows, status = 200) {
  const writes = rows.map(([path, data, partial]) => {
    const name = root + prefix + path;
    if (!data) return { delete: name };
    const updateTransforms = Object.keys(data)
      .filter((k) => data[k] === stamp)
      .map((fieldPath) => ({ fieldPath, setToServerValue: "REQUEST_TIME" }));
    return {
      update: { name, fields: field(data).mapValue.fields },
      updateTransforms,
      ...(partial
        ? {
            updateMask: {
              fieldPaths: Object.keys(field(data).mapValue.fields),
            },
          }
        : {}),
    };
  });
  const res = await fetch(rest + ":commit", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ writes }),
  });
  assert.equal(res.status, status, await res.text());
}
export async function read(token, path, status) {
  const res = await fetch(rest + prefix + path, {
    headers: token ? { Authorization: "Bearer " + token } : {},
  });
  assert.equal(res.status, status, await res.text());
}
export async function provision() {
  const accounts = [];
  for (const [order, displayName] of [
    "Ada",
    "Bruno",
    "Un nome particolarmente lungo",
    "Esterno",
  ].entries()) {
    const email = randomUUID() + "@example.invalid",
      password = randomUUID();
    const response = await fetch(auth, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email, password, returnSecureToken: true }),
    });
    const { localId: uid, idToken: token } = await response.json();
    assert.ok(token && uid);
    accounts.push({ email, password, uid, token });
    if (order < 3)
      await write("owner", [
        [
          "members/" + uid,
          { order, role: order === 0 ? "admin" : "member", displayName },
        ],
      ]);
  }
  return accounts;
}
export const sample = {
  places: { a: { name: "Punto A", lon: 105, lat: 18, colorKey: "#99c6ff" } },
  days: dates.map((date, index) => ({
    date,
    label: "Punto A",
    ...(index === 0 ? {} : { activity: `Giorno <${index + 1}>` }),
    stops: [{ placeId: "a", role: "primary" }],
    legs: [],
  })),
};
