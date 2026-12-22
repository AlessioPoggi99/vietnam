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
  ]);
  await deny(b, "sections/base-1", { ...row, kind: "predeparture" });
  const legacy = { ...row, createdBy: admin.uid, kind: "predeparture" };
  await deny(admin, "sections/base-1", legacy);
  // Simulate a section saved by the old seed.
  await write("owner", [
    ["sections/base-1", legacy],
    ["items/base-1-0", { ...row, createdBy: admin.uid, sectionId: "base-1" }],
  ]);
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
  await write(c.token, [["items/two", { name: "Cambio" }, true]], 403);
  await write(b.token, [["items/two", { name: "Cambio" }, true]]);
  await write(admin.token, [["sections/one", { archived: true }, true]]);
  await deny(b, "notes/n", { ...note, authorUid: c.uid });
  await deny(b, "notes/other", { ...note, date: sample.days[1].date });
  for (const text of ["   ", "\n", "X".repeat(1001)])
    await deny(b, "notes/other", { ...note, text });
  await deny(admin, "notes/n", null);
});
