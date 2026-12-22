import test from "node:test";
import { read, write, provision, stamp, sample } from "./emulator.mjs";
test("permessi Firestore con quattro identità locali", async () => {
  const [admin, b, c, out] = await provision();
  const path = "members/" + admin.uid;
  await read(null, path, 403);
  await read(out.token, path, 403);
  await read(b.token, path, 200);
  await read(admin.token, "private/resource", 403);
  const deny = (user, k, v) => write(user.token, [[k, v]], 403);
  await deny(admin, path, { role: "member" });
  await deny(out, "sections/other", { name: "X" });
  const day = sample.days[0],
    k = "days/" + day.date;
  await write(admin.token, [
    ["places/a", sample.places.a],
    [k, day],
  ]);
  await deny(b, k, day);
  await write(admin.token, [[k, { ...day, activity: "A".repeat(48) }]]);
  await deny(b, k, { ...day, activity: "Test" });
  for (const activity of ["   ", "A".repeat(49), 5])
    await deny(admin, k, { ...day, activity });
  const loop = {
    ...day,
    activity: "Giro in moto",
    stops: ["a", "b", "c"].map((placeId) => ({ placeId, role: "primary" })),
    legs: ["a", "b", "c"].map((from, i) => ({
      from,
      to: ["b", "c", "a"][i],
      mode: "motorbike",
      phase: "sameDay",
      confirmed: true,
      overnight: false,
    })),
  };
  await write(admin.token, [
    ["places/b", { ...sample.places.a, name: "B", lat: 19 }],
    ["places/c", { ...sample.places.a, name: "C", lat: 20 }],
    [k, loop],
  ]);
  for (const change of [
    { to: "absent" },
    { overnight: true },
    { journey: "x" },
  ])
    await deny(admin, k, { ...loop, legs: [{ ...loop.legs[0], ...change }] });
  await deny(b, "places/a", sample.places.a);
  await deny(admin, "places/a", { ...sample.places.a, lon: 12 });
  await deny(admin, k, {
    ...day,
    stops: [{ placeId: "absent", role: "primary" }],
  });
  await deny(admin, k, {
    ...day,
    legs: [
      {
        from: "a",
        to: "external-west",
        mode: "bus",
        phase: "sameDay",
        confirmed: true,
        overnight: false,
      },
    ],
  });
  await deny(admin, "days/2027-01-27", { ...day, date: "2027-01-27" });
  const row = {
    createdAt: stamp,
    createdBy: b.uid,
    name: "Test",
    order: 0,
    archived: false,
  };
  await write(b.token, [
    ["sections/one", { ...row, kind: "packing" }],
    ["items/two", { ...row, sectionId: "one" }],
  ]);
  await deny(b, "sections/base-0", { ...row, kind: "packing" });
  await deny(b, "items/base-0-0", { ...row, sectionId: "one" });
  await write(admin.token, [
    ["sections/base-0", { ...row, createdBy: admin.uid, kind: "packing" }],
    ["items/base-0-0", { ...row, createdBy: admin.uid, sectionId: "base-0" }],
    ["sections/custom", { ...row, createdBy: admin.uid, kind: "packing" }],
    [
      "items/custom-item",
      { ...row, createdBy: admin.uid, sectionId: "custom" },
    ],
  ]);
  await deny(b, "sections/base-1", { ...row, kind: "predeparture" });
  const legacy = { ...row, createdBy: admin.uid, kind: "predeparture" };
  await deny(admin, "sections/base-1", legacy);
  // Simulate a section saved by the old seed.
  await write("owner", [
    ["sections/base-1", legacy],
    ["items/base-1-0", { ...row, createdBy: admin.uid, sectionId: "base-1" }],
  ]);
  for (const id of [
    "sections/custom",
    "items/custom-item",
    "sections/base-0",
    "items/base-0-0",
    "sections/base-1",
    "items/base-1-0",
  ]) {
    await write(b.token, [[id, { name: "Nuovo nome" }, true]]);
    await write(c.token, [[id, { name: "Secondo nome" }, true]]);
    await write(out.token, [[id, { name: "Esterno" }, true]], 403);
    for (const change of [
      { archived: true },
      { name: "Altro", archived: true },
      { name: " " },
      { name: "x".repeat(101) },
      { createdBy: b.uid },
      { order: 10 },
    ])
      await write(b.token, [[id, change, true]], 403);
  }
  await write(b.token, [["items/base-0-0", { sectionId: "one" }, true]], 403);
  await write(b.token, [["items/manual", { ...row, sectionId: "base-0" }]]);
  for (const id of ["sections/one", "items/manual", "items/two"]) {
    await write(c.token, [[id, { name: "Altro" }, true]]);
    await write(c.token, [[id, { archived: true }, true]], 403);
    await write(c.token, [[id, { createdBy: c.uid }, true]], 403);
  }
  await write(b.token, [["items/manual", { archived: true }, true]]);
  await write(c.token, [["items/manual", { archived: false }, true]], 403);
  await write(admin.token, [["items/base-0-0", { archived: true }, true]]);
  await write(b.token, [["items/base-0-0", { name: "Altro" }, true]], 403);
  const packed = {
    itemId: "base-1-0",
    uid: b.uid,
    value: "yes",
    packed: true,
    updatedAt: stamp,
  };
  await write(b.token, [["statuses/base-1-0__" + b.uid, packed]]);
  await deny(c, "statuses/base-1-0__" + b.uid, packed);
  await deny(b, "items/three", { ...row, sectionId: "absent" });
  await deny(c, "items/two", { ...row, name: "Altro", sectionId: "one" });
  await deny(b, "items/two", { ...row, sectionId: "other" });
  await deny(admin, "sections/one", null);
  const status = { itemId: "two", uid: b.uid, value: "yes", updatedAt: stamp };
  const key = "statuses/two__" + b.uid;
  await write(b.token, [[key, { ...status, packed: true }]]);
  await deny(b, key, { ...status, value: "bad" });
  await deny(b, key, { ...status, value: "maybe", packed: true });
  await deny(b, key, { ...status, uid: c.uid });
  await deny(b, "statuses/bad", status);
  await deny(c, key, status);
  await deny(admin, key, null);
  await write(b.token, [[key, null]]);
  const note = {
    text: "Nota",
    authorUid: b.uid,
    date: day.date,
    createdAt: stamp,
    updatedAt: stamp,
    archived: false,
  };
  await write(b.token, [["notes/n", note]]);
  const edit = ["notes/n", { text: "Cambio", updatedAt: stamp }, true];
  await write(c.token, [edit], 403);
  await write(b.token, [edit]);
  await write(admin.token, [
    ["notes/n", { archived: true, updatedAt: stamp }, true],
  ]);
  await write(
    b.token,
    [["notes/n", { date: sample.days[1].date, updatedAt: stamp }, true]],
    403,
  );
  await write(b.token, [["items/two", { name: "Cambio" }, true]]);
  await write(admin.token, [["sections/one", { archived: true }, true]]);
  await deny(b, "notes/n", { ...note, authorUid: c.uid });
  await deny(b, "notes/other", { ...note, date: sample.days[1].date });
  for (const text of ["   ", "\n", "X".repeat(1001)])
    await deny(b, "notes/other", { ...note, text });
  await deny(admin, "notes/n", null);
});
