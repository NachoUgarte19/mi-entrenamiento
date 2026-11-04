const { chromium, expect } = require("@playwright/test");
(async () => {
  const browser = await chromium.launch({ channel: "msedge", headless: true });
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

    const customFront = {
      id: "my-front",
      name: "Front lever",
      group: "Mi skill",
      unit: "seconds",
      load: "none",
      notes: "Mis notas",
    };
    remote.set(customFront.id, {
      id: customFront.id,
      kind: "exercise",
      data: customFront,
      revision: 1,
      deleted: false,
    });
    const aerobic = {
      id: "history-cardio",
      activity: "run",
      date: localDate(date),
      distanceKm: 5,
      durationSeconds: 1800,
      rpe: 6,
      notes: "Trote de prueba",
    };
    const old = remote.get(session.id);
    old.data.items[0].progression = "Tuck";
    old.data.notes = 'Clase, "especial"\nNotas con acento';
    remote.set(aerobic.id, {
      id: aerobic.id,
      kind: "cardio",
      data: aerobic,
      revision: 1,
      deleted: false,
    });
    const pending = {
      ...session,
      id: "pending-history",
      status: "active",
      finishedAt: null,
      date: localDate(today),
      notes: "Pendiente",
    };
    remote.set(pending.id, {
      id: pending.id,
      kind: "session",
      data: pending,
      revision: 1,
      deleted: false,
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
    await page.getByRole("button", { name: "Ejercicios", exact: true }).click();
    await context.setOffline(true);
    await page
      .getByRole("button", {
        name: "Completar biblioteca de calistenia",
        exact: true,
      })
      .click();
    await expect(
      page.getByRole("button", {
        name: "Completar biblioteca de calistenia",
        exact: true,
      }),
    ).toHaveCount(0);
    await page
      .getByLabel("Buscar ejercicio", { exact: true })
      .fill("bandera humana");
    await expect(page.locator(".exercise-library-row h3")).toHaveText(
      "Human flag",
    );
    await page
      .getByLabel("Buscar ejercicio", { exact: true })
      .fill("front lever");
    await expect(
      page
        .locator(".exercise-library-row h3")
        .filter({ hasText: /^Front lever$/ }),
    ).toHaveCount(1);
    await page.getByLabel("Buscar ejercicio", { exact: true }).fill("push ups");
    await expect(
      page.getByRole("heading", { name: "Flexiones de brazos", exact: true }),
    ).toBeVisible();
    // The imported library is still available after going online and reloading.
    await context.setOffline(false);
    await page.reload();
    await nav("Rutinas");
    await page.getByRole("button", { name: "Ejercicios", exact: true }).click();
    await page
      .getByLabel("Buscar ejercicio", { exact: true })
      .fill("bandera humana");
    await expect(page.locator(".exercise-library-row h3")).toHaveText(
      "Human flag",
    );
    await nav("Progreso");
    await page
      .getByRole("button", { name: "Exportar historial", exact: true })
      .click();
    const dialog = page.getByRole("dialog", {
      name: "Exportar historial",
      exact: true,
    });
    await expect(dialog).toContainText("1 entrenamiento finalizado");
    await expect(dialog).toContainText("1 actividad de cardio");
    const getDownload = async (name) => {
      const promise = page.waitForEvent("download");
      await dialog.getByRole("button", { name, exact: true }).click();
      const download = await promise;
      const path = await download.path();
      return {
        name: download.suggestedFilename(),
        text: await require("node:fs/promises").readFile(path, "utf8"),
      };
    };
    const jsonDownload = await getDownload("Descargar JSON para analizar");
    expect(jsonDownload.name).toMatch(/\.json$/);
    const report = JSON.parse(jsonDownload.text);
    expect(report.format).toBe("mi-entrenamiento-history");
    expect(report.sessions).toHaveLength(1);
    expect(report.cardio).toHaveLength(1);
    expect(report.sessions[0].items[0].progression).toBe("Tuck");
    expect(report.sessions[0].items[0].sets[0].weight).toBe(5);
    expect(jsonDownload.text).not.toContain("access_token");
    expect(report.summary.completedSets).toBe(2);
    const csv = await getDownload("Descargar CSV");
    expect(csv.name).toMatch(/\.csv$/);
    expect(csv.text).toContain('"Tuck"');
    expect(csv.text).toContain('"Correr","5","1800","Trote de prueba"');
    expect(csv.text).toContain('""especial""');
    await dialog
      .getByLabel("Incluir sesiones en curso", { exact: true })
      .check();
    const withActive = JSON.parse(
      (await getDownload("Descargar JSON para analizar")).text,
    );
    expect(withActive.summary.activeSessions).toBe(1);
    expect(withActive.sessions).toHaveLength(2);
    await dialog
      .getByLabel("Incluir sesiones en curso", { exact: true })
      .uncheck();
    await dialog.getByLabel("Desde", { exact: true }).fill(localDate(today));
    await dialog.getByLabel("Hasta", { exact: true }).fill(localDate(today));
    await expect(
      dialog.getByRole("button", { name: "Descargar CSV", exact: true }),
    ).toBeDisabled();
    await expect(dialog).toContainText("No hay registros");
    await dialog.getByLabel("Hasta", { exact: true }).fill(localDate(date));
    await expect(dialog.getByRole("alert")).toContainText("fecha desde");
    await dialog.getByLabel("Desde", { exact: true }).fill(localDate(date));
    for (const width of [320, 390, 1280]) {
      await page.setViewportSize({ width, height: 844 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
      expect(
        await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth),
      ).toBe(true);
    }
    await page.setViewportSize({ width: 390, height: 844 });
    await require("node:fs/promises").mkdir("test-results", {
      recursive: true,
    });
    await page.screenshot({ path: "test-results/history-export-mobile.png" });
    await dialog.getByRole("button", { name: "Cerrar", exact: true }).click();
    await page
      .getByRole("button", { name: "Cuenta y ajustes", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Exportar historial", exact: true })
      .click();
    await expect(dialog).toBeVisible();
    if (errors.length) throw Error(errors.join("\n"));
    console.log(
      "PASS: offline catalog import, alias search, duplicate avoidance, reload, JSON/CSV downloads, variant and cardio details, active session option, date range, empty states and mobile/desktop layout.",
    );
  } finally {
    await browser.close();
  }
})().catch((e) => {
  console.error(e);
  process.exit(1);
});
