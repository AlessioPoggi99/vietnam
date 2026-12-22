import assert from "node:assert/strict";
import fs from "node:fs";
import { chromium } from "playwright";
import { createServer } from "vite";
import { provision, sample } from "./emulator.mjs";
import { dates } from "../src/model.ts";
process.env.VITE_FIREBASE_EMULATORS = "true";
const [admin, member] = await provision();
const server = await createServer({ server: { host: "127.0.0.1" } });
await server.listen();
const browser = await chromium.launch();
const errors = [];
async function login(account) {
  const page = await browser.newPage({
    hasTouch: true,
    viewport: { width: 390, height: 844 },
  });
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") errors.push(msg.text());
  });
  page.on("dialog", (d) => d.accept());
  await page.goto(server.resolvedUrls.local[0] + "#viaggio/" + dates[0]);
  await page.getByLabel("Nome utente").fill(account.email.split("@")[0]);
  await page.getByLabel("Password").fill(account.password);
  await page.getByText("Accedi").click();
  await page.waitForSelector("#trip");
  await page.waitForSelector("dialog[open] #welcome");
  assert.match(await page.locator("#welcome").innerText(), /swipe.*centro/);
  await page.waitForSelector("#home-install");
  assert.equal(await page.locator("#add-home").innerText(), "Aggiungi");
  await page.locator("#welcome .close").click();
  return page;
}
try {
  const p = await login(admin);
  const click = (s) => p.locator(s).first().click();
  const key = (k) => p.keyboard.press(k);
  await click("#account");
  const file = "itinerary.seed.json";
  const itinerary = fs.existsSync(file)
    ? JSON.parse(fs.readFileSync(file))
    : sample;
  await p.locator("dialog input").setInputFiles(
    fs.existsSync(file)
      ? file
      : {
          name: "input.json",
          mimeType: "application/json",
          buffer: Buffer.from(JSON.stringify(sample)),
        },
  );
  await p.getByText("18 giornate importate").waitFor();
  await click("#seed");
  await p.locator("#feedback").filter({ hasText: "Salvato" }).waitFor();
  await key("Escape");
  await click("#notes");
  assert.equal(
    await p.locator("article:has(#countdown) small").innerText(),
    "Ale",
  );
  assert.equal(await p.locator("#notes span").innerText(), "1");
  await key("Escape");
  const cdp = await p.context().newCDPSession(p);
  async function swipe(left) {
    const from = left ? 290 : 100;
    const to = left ? 100 : 290;
    const touch = (type, x) =>
      cdp.send("Input.dispatchTouchEvent", {
        type,
        touchPoints: x == null ? [] : [{ x, y: 260 }],
      });
    await touch("touchStart", from);
    await touch("touchMove", (from + to) / 2);
    await touch("touchMove", to);
    await touch("touchEnd");
    await p.evaluate(() => document.getAnimations().forEach((a) => a.finish()));
  }
  await swipe(true);
  await p.waitForSelector("#packing");
  await swipe(true);
  assert.ok(p.url().endsWith("#checklist"));
  await swipe(false);
  await p.waitForSelector("#trip");
  assert.ok(p.url().endsWith(dates[0]));
  for (const [width, height] of [
    [320, 568],
    [375, 667],
    [390, 844],
    [430, 932],
    [768, 1024],
    [844, 390],
    [1024, 768],
    [1440, 900],
  ]) {
    await p.setViewportSize({ width, height });
    const nav = await p.locator("nav").boundingBox();
    const tabs = await p
      .locator("nav a")
      .evaluateAll((links) =>
        links.map((a) => a.getBoundingClientRect().width),
      );
    assert.ok(Math.abs(tabs[0] - tabs[1]) < 1);
    assert.ok(Math.abs(nav.x + nav.width / 2 - width / 2) < 1);
    assert.equal(
      await p.locator("header h1").innerText(),
      width <= 700 ? "" : "Vietnam",
    );
    assert.ok(await p.locator("header h1 svg").isVisible());
    for (const date of dates) {
      await p.evaluate((date) => (location.hash = "viaggio/" + date), date);
      // Resolve and measure the same visible button in one browser frame.
      const context = `${date} at ${width}×${height}`;
      const sample = await p
        .waitForFunction(
          ({ day, width }) => {
            const trip = document.querySelector("#trip:not([hidden])");
            const button = trip?.querySelector(
              '#selector button[aria-current="date"]',
            );
            if (
              !button ||
              Number(button.dataset.n) !== day ||
              innerWidth !== width
            )
              return false;
            if (trip.getAnimations().some((a) => a.playState === "running"))
              return false;
            const rect = button.getBoundingClientRect();
            if (
              !rect.width ||
              !rect.height ||
              getComputedStyle(button).visibility !== "visible"
            )
              return false;
            return { center: rect.left + rect.width / 2 };
          },
          { day: Number(date.slice(-2)), width },
          { timeout: 5000 },
        )
        .catch((error) => {
          throw new Error(`Selected day not visible: ${context}, ${p.url()}`, {
            cause: error,
          });
        });
      const { center } = await sample.jsonValue();
      await sample.dispose();
      const current = itinerary.days.find((d) => d.date === date);
      assert.equal(await p.locator("#details h2").textContent(), current.label);
      assert.deepEqual(
        await p.locator("#details .activity").allTextContents(),
        current.activity ? [current.activity] : [],
      );
      assert.ok(
        Math.abs(center - width / 2) < 1,
        `${context}: center ${center}, expected ${width / 2}`,
      );
      assert.equal(
        await p.locator("#selector > button").first().isDisabled(),
        date === dates[0],
      );
      assert.equal(
        await p.locator("#selector > button").last().isDisabled(),
        date === dates.at(-1),
      );
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    }
    await click('a[href="#checklist"]');
    await p.waitForSelector(".cell");
    assert.equal(
      await p
        .locator("#progress")
        .evaluate((el) => getComputedStyle(el).textAlign),
      "center",
    );
    assert.equal(await p.locator(".mine small").first().innerText(), "Tu");
    assert.equal(
      await p.locator("tbody tr:first-child").first().locator("td").count(),
      3,
    );
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("nav a");
    await p.waitForSelector("#trip");
  }
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.locator("[aria-current=date]").focus();
  await key("ArrowLeft");
  await p.waitForURL("**/#viaggio/" + dates[16]);
  await p.goBack();
  await p.waitForURL("**/#viaggio/" + dates[17]);
  await p.goForward();
  await p.reload();
  await p.waitForSelector("#trip");
  assert.equal(await p.locator("dialog[open] #welcome").count(), 0);
  await click("#account");
  await click("#guide");
  await p.waitForSelector("dialog[open] #welcome");
  await p.evaluate(() => {
    const request = new Event("beforeinstallprompt", { cancelable: true });
    request.prompt = async () => ({ outcome: "dismissed" });
    window.dispatchEvent(request);
  });
  await click("#home-install button");
  await p.waitForSelector("#install-help:not(:empty)");
  assert.equal(await p.locator("#add-home").isVisible(), false);
  await p.evaluate(() => window.dispatchEvent(new Event("appinstalled")));
  assert.equal(await p.locator("#home-install").isVisible(), false);
  await key("Escape");
  const q = await login(member);
  await q.locator("#account").click();
  assert.equal(await q.locator("#import,#seed").count(), 0);
  await q.locator("dialog #exit").waitFor();
  assert.equal(await q.locator("dialog h2").innerText(), "Account");
  await q.keyboard.press("Escape");
  await q.evaluate((date) => (location.hash = "viaggio/" + date), dates[16]);
  await Promise.all(
    [p, q].map(async (page, i) => {
      await page.locator("#notes").click();
      await page
        .locator("#note")
        .fill(`<img src=x> ${i} (https://example.org/nota).`);
      await page.locator("#compose .primary").click();
      await page.locator("#entries article").nth(1).waitFor();
      assert.equal(await page.locator("#entries img").count(), 0);
      assert.equal(
        await page
          .locator('#entries a[href="https://example.org/nota"]')
          .count(),
        2,
      );
      await page.keyboard.press("Escape");
      await page.locator('a[href="#checklist"]').click();
    }),
  );
  await p.locator("#groups .add").first().click();
  const input = p.locator("#groups input:visible");
  await input.fill("Test");
  await q.locator(".cell").first().click();
  await q.locator("[data-value=maybe]").click();
  await p.waitForSelector("td span .maybe");
  async function renameAsMember(control, name) {
    await control.click();
    assert.equal(await q.locator("#edit .plain").count(), 0);
    await q.locator("#edit input").fill(name);
    await q.locator("#edit .primary").click();
    await p.locator("#groups").getByText(name, { exact: true }).waitFor();
    await q.locator("#edit").waitFor({ state: "hidden" });
  }
  await renameAsMember(q.locator('[data-row="base-0"]'), "Documenti & altro");
  await renameAsMember(
    q.locator('[data-row="base-0-0"]'),
    "Documento di viaggio",
  );
  await p
    .locator(
      '#progress progress[aria-label="Documenti & altro, scelte decise"]',
    )
    .waitFor();
  await p
    .locator("#group-base-0 tbody tr:first-child td span .maybe")
    .waitFor();
  assert.equal(await input.inputValue(), "Test");
  await input.press("Enter");
  await p.getByText("Test", { exact: true }).waitFor();
  await renameAsMember(
    q.getByRole("button", { name: "Test", exact: true }),
    "Voce rinominata",
  );
  await p.locator("#add .add").click();
  await p.locator("#add input").fill("Sezione manuale");
  await p.locator("#add input").press("Enter");
  await renameAsMember(
    q.getByRole("button", { name: "Gestisci Sezione manuale" }),
    "Sezione rinominata",
  );
  for (const value of ["yes", "packed", "no", "maybe", "unset"]) {
    await click(".cell");
    await click("[data-value=" + value + "]");
    await p
      .locator(".cell")
      .first()
      .locator("." + value)
      .waitFor();
  }
  assert.equal(await p.locator("#packing .legend").count(), 1);
  assert.match(await p.locator("#packing .legend").innerText(), /Porto\/Fatto/);
  const progress = () =>
    p
      .locator("#progress progress")
      .evaluateAll((nodes) => nodes.map((n) => n.value));
  assert.deepEqual(await progress(), [0, 0]);
  await click("#group-base-2 .cell");
  await click("[data-value=packed]");
  await p.waitForSelector("#group-base-2 .cell .packed");
  assert.deepEqual(await progress(), [0, 1]);
  await click("#group-base-0 .cell");
  await click("[data-value=no]");
  await p.waitForSelector("#group-base-0 .cell .no");
  assert.deepEqual(await progress(), [1, 1]);
  await click('[data-filter="2"]');
  assert.deepEqual(await progress(), [1, 1]);
  assert.equal(await p.locator("#group-base-2 .cell .packed").count(), 1);
  await click('[data-filter="0"]');
  await p.getByText("Voce rinominata", { exact: true }).click();
  const linkedName = "Modulo (https://example.org/modulo)";
  await p.locator("#edit input").fill(linkedName);
  await click("#edit .primary");
  const link = '#groups a[href="https://example.org/modulo"]';
  await q.waitForSelector(link);
  await p
    .context()
    .route("https://example.org/modulo", (route) =>
      route.fulfill({ body: "OK" }),
    );
  const opened = p.waitForEvent("popup");
  await click(link);
  const popup = await opened;
  await popup.waitForURL("https://example.org/modulo");
  await popup.close();
  assert.equal(await p.locator("dialog[open]").count(), 0);
  await p.getByRole("button", { name: "Gestisci " + linkedName }).click();
  assert.equal(await p.locator("#edit input").inputValue(), linkedName);
  await p.locator("#edit input").fill("Nuovo");
  await click("#edit .primary");
  await q.locator(link).waitFor({ state: "detached" });
  await p.getByText("Nuovo", { exact: true }).click();
  await click("#edit .plain");
  await p.getByText("Nuovo", { exact: true }).waitFor({ state: "detached" });
  assert.deepEqual(errors, []);
} finally {
  await browser.close();
  await server.close();
}
