import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import { calisthenicsAdditions } from "../lib/calisthenics";
import {
  calisthenicsCatalog,
  missingCalisthenics,
} from "../lib/calisthenics-library";
import { exerciseSchema, type Exercise } from "../lib/model";
import { seedExercises } from "../lib/seeds";
import { db, addCalisthenicsLibrary, records, save } from "../lib/store";
import { searchOptions } from "../lib/exercise-search";
Object.assign(globalThis, { window: new EventTarget() });
test("calisthenics catalog has unique ids and valid units; aliases find skills and basic exercises", () => {
  assert.equal(
    new Set(seedExercises.map((e) => e.id)).size,
    seedExercises.length,
  );
  for (const exercise of calisthenicsCatalog) exerciseSchema.parse(exercise);
  assert.equal(
    calisthenicsAdditions.find((e) => e.id === "calis-front-lever")?.unit,
    "seconds",
  );
  assert.equal(
    calisthenicsAdditions.find((e) => e.id === "calis-muscleup-bar")?.unit,
    "reps",
  );
  assert.equal(
    searchOptions(calisthenicsCatalog, "bandera humana")[0].id,
    "calis-human-flag",
  );
  assert.equal(
    searchOptions(calisthenicsCatalog, "push ups")[0].id,
    "calis-pushup",
  );
  assert.equal(searchOptions(calisthenicsCatalog, "chin up")[0].id, "pullup");
  // Variants are not separate exercises.
  for (const id of ["chinup", "calis-muscleup-rings", "calis-ring-pushup"])
    assert.equal(
      calisthenicsCatalog.some((e) => e.id === id),
      false,
    );
  assert.equal(
    searchOptions(calisthenicsCatalog, "muscle up anillas")[0].id,
    "calis-muscleup-bar",
  );
});
test("adding only missing exercises is repeatable, scoped by account and preserves deleted and customized entries", async () => {
  const owner = "catalog-owner";
  const custom: Exercise = {
    id: "my-front",
    name: "FRONTLEVER",
    group: "Mi skill",
    unit: "seconds",
    load: "none",
    notes: "Propio",
  };
  await save(owner, "exercise", custom);
  const deleted = calisthenicsAdditions.find((e) => e.id === "calis-pushup")!;
  await save(owner, "exercise", deleted, true);
  await save(owner, "exercise", {
    ...seedExercises.find((e) => e.id === "pullup")!,
    name: "Mis dominadas",
  });
  const expected = missingCalisthenics(await records(owner)).length;
  assert.ok(expected > 0);
  const counts = await Promise.all([
    addCalisthenicsLibrary(owner),
    addCalisthenicsLibrary(owner),
  ]);
  assert.equal(
    counts.reduce((a, b) => a + b, 0),
    expected,
  );
  assert.equal(await addCalisthenicsLibrary(owner), 0);
  const saved = await records(owner);
  assert.deepEqual(saved.find((r) => r.id === custom.id)?.data, custom);
  assert.equal(
    saved.some((r) => r.id === "calis-front-lever"),
    false,
  );
  assert.equal(saved.find((r) => r.id === deleted.id)?.deleted, true);
  assert.equal(
    (saved.find((r) => r.id === "pullup")?.data as Exercise).name,
    "Mis dominadas",
  );
  assert.equal((await records("unrelated-catalog-owner")).length, 0);
  assert.ok(saved.filter((r) => !r.deleted).every((r) => r.dirty));
});
test("custom English names and punctuation avoid duplicate Spanish catalog entries", async () => {
  const owner = "catalog-alias";
  await save(owner, "exercise", {
    id: "mine",
    name: "Push ups",
    group: "Empuje",
    unit: "reps",
    load: "none",
    notes: "",
  });
  const missing = missingCalisthenics(await records(owner));
  assert.equal(
    missing.some((e) => e.id === "calis-pushup"),
    false,
  );
  assert.equal(
    missing.some((e) => e.id === "calis-ring-row"),
    false,
  );
  assert.equal(
    missing.some((e) => e.id === "calis-australian"),
    true,
  );
});
