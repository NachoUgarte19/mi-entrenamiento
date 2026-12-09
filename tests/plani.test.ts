import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  planiNewExercises,
  planiReusedExercises,
  planiRoutines,
} from "../lib/plani";
import { createSession, validatePayload, type Routine } from "../lib/model";
import { parseDecimal } from "../lib/decimal";
import { seedExercises, seedRoutines } from "../lib/seeds";
import { addPlaniRoutines, db, records, save } from "../lib/store";
Object.assign(globalThis, { window: new EventTarget() });

test("parseDecimal accepts comma and dot", () => {
  assert.equal(parseDecimal("12,5"), 12.5);
  assert.equal(parseDecimal("12.5"), 12.5);
  assert.equal(parseDecimal("12,"), 12);
  assert.equal(parseDecimal(",5"), 0.5);
  assert.equal(parseDecimal(""), null);
  assert.equal(parseDecimal("abc"), null);
  assert.equal(parseDecimal("1,2,3"), null);
});

test("plani routines are valid and every exercise exists", () => {
  const exercises = [...planiNewExercises, ...planiReusedExercises];
  for (const e of exercises) validatePayload("exercise", e);
  const counts = planiRoutines.map((r) => {
    validatePayload("routine", r);
    return createSession(r, exercises).items.length;
  });
  assert.deepEqual(counts, [16, 17, 18]);
  const ids = planiRoutines.flatMap((r) => r.items.map((i) => i.id));
  assert.equal(new Set(ids).size, ids.length);
});

test("adding the plani archives old routines, keeps edits and is idempotent", async () => {
  const owner = "plani-test";
  await db.records.where("owner").equals(owner).delete();
  for (const e of seedExercises) await save(owner, "exercise", e);
  for (const r of seedRoutines) await save(owner, "routine", r);
  const goblet = seedExercises.find((e) => e.id === "goblet")!;
  await save(owner, "exercise", { ...goblet, notes: "mía" });
  await save(owner, "exercise", goblet, true); // deleted: plan must restore it
  await save(owner, "exercise", {
    ...seedExercises.find((e) => e.id === "dips")!,
    notes: "mía",
  });
  assert.equal(await addPlaniRoutines(owner), seedRoutines.length);
  assert.equal(await addPlaniRoutines(owner), 0);
  const all = await records(owner);
  const routines = all.filter((r) => r.kind === "routine" && !r.deleted);
  assert.equal(routines.length, seedRoutines.length + 3);
  for (const r of routines)
    assert.equal(
      Boolean((r.data as Routine).archived),
      !r.id.startsWith("routine-plani-"),
    );
  const get = (id: string) => all.find((r) => r.id === id)!;
  assert.equal(get("goblet").deleted, false);
  assert.equal((get("dips").data as { notes: string }).notes, "mía");
});
