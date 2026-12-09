const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch(
    process.env.BROWSER_CHANNEL ? { channel: process.env.BROWSER_CHANNEL } : {},
  );
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
      serviceWorkers: "block",
    });
    const page = await context.newPage(),
      errors = [];
    page.on("pageerror", (e) => errors.push(e.message));
    const email = "password-test@example.test",
      password = "  simulated-password-42  ";
    let attempts = 1;
    const remote = new Map();
    const today = new Date();
    const date = new Date(today);
    date.setDate(date.getDate() - 1);
    const localDate = (d) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const exercise = {
      id: "test-pull",
      name: "Dominada de prueba",
      group: "Tirón",
      unit: "reps",
      load: "added",
      notes: "",
    };
    const item = {
      id: "test-item",
      exerciseId: exercise.id,
      block: "Principal",
      sets: 2,
      target: "8-10",
      rest: 90,
      optional: false,
      notes: "",
      circuit: "",
    };
    const routine = {
      id: "test-routine",
      name: "Rutina de prueba",
      category: "pull",
      items: [item],
      notes: "",
    };
    const session = {
      id: "test-history",
      planId: null,
      routineId: routine.id,
      title: routine.name,
      category: "pull",
      date: localDate(date),
      startedAt: date.toISOString(),
      finishedAt: date.toISOString(),
      status: "completed",
      notes: "",
      items: [
        {
          ...item,
          exercise,
          skipped: false,
          sets: [
            { id: "s1", value: 10, weight: 5, rir: 2, rpe: 8, done: true },
            { id: "s2", value: 8, weight: 5, rir: 3, rpe: 7, done: true },
          ],
        },
      ],
    };
    for (const [kind, data] of [
      ["exercise", exercise],
      ["routine", routine],
      ["session", session],
    ])
      remote.set(data.id, {
        kind,
        id: data.id,
        data,
        revision: 1,
        deleted: false,
      });
    await page.route("https://*.supabase.co/**", async (route) => {
      const request = route.request(),
        url = request.url(),
        data = request.postDataJSON();
      if (url.includes("/auth/v1/token?grant_type=password")) {
        attempts++;
        if (data.email !== email) throw Error("Unexpected email");
        if (attempts === 1)
          return route.fulfill({
            status: 400,
            json: {
              code: "invalid_credentials",
              error_code: "invalid_credentials",
              msg: "Invalid login credentials",
            },
          });
        if (data.password !== password) throw Error("Password was modified");
        const id = "01234567-89ab-4def-8123-456789abcdef",
          exp = Math.floor(Date.now() / 1000) + 3600;
        const jwt =
          Buffer.from(JSON.stringify({ alg: "HS256", typ: "JWT" })).toString(
            "base64url",
          ) +
          "." +
          Buffer.from(
            JSON.stringify({ sub: id, exp, role: "authenticated" }),
          ).toString("base64url") +
          ".signature";
        return route.fulfill({
          json: {
            access_token: jwt,
            refresh_token: "fake-test-refresh",
            expires_in: 3600,
            token_type: "bearer",
            user: {
              id,
              email,
              aud: "authenticated",
              role: "authenticated",
              app_metadata: {},
              user_metadata: {},
              created_at: new Date().toISOString(),
            },
          },
        });
      }
      if (url.includes("/rest/v1/training_records"))
        return route.fulfill({ json: [...remote.values()] });
      if (url.includes("/rest/v1/rpc/apply_training_record")) {
        const record = {
          id: data.record_id,
          kind: data.record_kind,
          data: data.record_data,
          revision: data.expected_revision + 1,
          deleted: data.is_deleted,
        };
        remote.set(record.id, record);
        return route.fulfill({ json: { ok: true, record } });
      }
      throw Error(
        "Unexpected request (email/redirect flows must not be used): " + url,
      );
    });

    await page.goto(process.env.TEST_URL || "http://localhost:3004");
    await page.getByLabel("Tu correo", { exact: true }).fill(email);
    await page.locator("input[name=password]").fill(password);
    await page
      .getByRole("button", { name: "Iniciar sesión", exact: true })
      .click();
    const nav = async (name) =>
      page
        .locator(".mobile-nav")
        .getByRole("button", { name, exact: true })
        .click();
    await nav("Rutinas");
    const add = page.getByRole("button", {
      name: "Agregar plani semanal",
      exact: true,
    });
    await add.click();
    await expect(add).toHaveCount(0);
    const card = (name) =>
      page.locator(".routine-card").filter({
        has: page.getByRole("heading", { name, exact: true }),
      });
    for (const name of [
      "Día 1 · Tirón explosivo + transición",
      "Día 2 · Empuje + elbow lever",
      "Día 3 · Muscle up completo + volumen",
    ])
      await expect(card(name)).toBeVisible();
    // Old routine is collapsed under "Rutinas anteriores".
    await expect(card("Rutina de prueba")).toBeHidden();
    const previous = page.locator(".previous-routines > summary");
    await expect(previous).toHaveText("Rutinas anteriores (1)");
    await previous.click();
    await expect(card("Rutina de prueba")).toBeVisible();
    await page.screenshot({ path: "/tmp/plani-routines.png", fullPage: true });
    // Restore and archive again.
    await card("Rutina de prueba").locator(".card-menu > summary").click();
    await card("Rutina de prueba")
      .getByRole("button", {
        name: "Volver a rutinas actuales: Rutina de prueba",
      })
      .click();
    await expect(previous).toHaveCount(0);
    await card("Rutina de prueba").locator(".card-menu > summary").click();
    await card("Rutina de prueba")
      .getByRole("button", {
        name: "Mover a rutinas anteriores: Rutina de prueba",
      })
      .click();
    await expect(previous).toHaveText("Rutinas anteriores (1)");
    // Home shows only current routines.
    await nav("Entrenar");
    await expect(page.locator(".routine-shortcuts")).not.toContainText(
      "Rutina de prueba",
    );
    await nav("Rutinas");
    await card("Día 1 · Tirón explosivo + transición")
      .getByRole("button", { name: "Entrenar ahora", exact: true })
      .click();
    await expect(page.locator(".session-view h1")).toHaveText(
      "Día 1 · Tirón explosivo + transición",
    );
    const pick = async (text) => {
      await page.locator(".exercise-picker").getByRole("combobox").fill(text);
      await page
        .getByRole("option", { name: text, exact: false })
        .first()
        .click();
    };
    await pick("Sentadilla búlgara");
    await expect(page.locator(".exercise-panel")).toContainText("6–8 c/pierna");
    const kilos = page.getByRole("textbox", {
      name: "Serie 1, kilos",
      exact: true,
    });
    await kilos.fill("12,5");
    await page
      .getByRole("textbox", { name: "Serie 1, Reps", exact: true })
      .fill("8");
    await page
      .getByRole("button", { name: "Completar serie 1", exact: true })
      .click();
    await expect(kilos).toHaveValue("12,5");
    await page
      .getByRole("textbox", { name: "Serie 2, kilos", exact: true })
      .fill("12.5");
    await page
      .getByRole("textbox", { name: "Serie 2, kilos", exact: true })
      .blur();
    await expect(
      page.getByRole("textbox", { name: "Serie 2, kilos", exact: true }),
    ).toHaveValue("12,5");
    // Dips with no extra weight: empty "lastre" counts as 0 kg.
    await pick("Fondos en paralelas");
    await page
      .getByRole("textbox", { name: "Serie 1, Reps", exact: true })
      .fill("8");
    await page
      .getByRole("button", { name: "Completar serie 1", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Desmarcar serie 1", exact: true }),
    ).toBeVisible();
    await page.waitForTimeout(1500);
    await page.reload();
    await page
      .getByRole("button", { name: "Continuar entrenamiento", exact: true })
      .click();
    await expect(page.locator(".session-view h1")).toBeVisible();
    await pick("Sentadilla búlgara");
    await expect(
      page.getByRole("textbox", { name: "Serie 1, kilos", exact: true }),
    ).toHaveValue("12,5");
    const stored = await page.evaluate(async () => {
      const req = indexedDB.open("mi-entrenamiento-v1");
      const dbi = await new Promise(
        (r) => (req.onsuccess = () => r(req.result)),
      );
      const all = await new Promise((r) => {
        const q = dbi.transaction("records").objectStore("records").getAll();
        q.onsuccess = () => r(q.result);
      });
      const s = all.find(
        (x) => x.kind === "session" && x.data.status === "active",
      );
      return s.data.items.map((i) => [
        i.exercise.id,
        i.sets.map((x) => x.weight),
      ]);
    });
    const bulg = stored.find(([id]) => id === "bulgarian")[1];
    if (bulg[0] !== 12.5 || bulg[1] !== 12.5) throw Error("weight " + bulg);
    const dips = stored.find(([id]) => id === "dips")[1];
    if (dips[0] !== 0) throw Error("dips " + dips);
    if (!remote.has("routine-plani-d3")) throw Error("not synced");
    if (!remote.get("test-routine").data.archived) throw Error("not archived");
    if (remote.get("test-history").data.items[0].sets[0].weight !== 5)
      throw Error("history changed");
    if (errors.length) throw Error(errors.join("\n"));
    console.log(
      "PASS: plani semanal, rutinas anteriores, decimales con coma y punto, lastre vacío = 0.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
