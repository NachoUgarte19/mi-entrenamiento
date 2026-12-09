import "fake-indexeddb/auto";
import { test } from "node:test";
import assert from "node:assert/strict";
import type { Exercise, Routine, TrainingSession } from "../lib/model";
import { createSession } from "../lib/model";
import { exercisePoints, previousItem } from "../lib/progress";
import { db, mergeVariants, records, save } from "../lib/store";
Object.assign(globalThis, { window: new EventTarget() });

const exercise = (
  id: string,
  name: string,
  unit: Exercise["unit"] = "reps",
  load: Exercise["load"] = "none",
): Exercise => ({ id, name, group: "Test", unit, load, notes: "" });
const old = [
  exercise("pullup", "Dominadas pronas a mentón", "reps", "added"),
  exercise("chinup", "Dominadas supinas", "reps", "added"),
  exercise("calis-muscleup-bar", "Muscle-up en barra"),
  exercise("calis-muscleup-rings", "Muscle-up en anillas"),
  exercise("plani-band-transition", "Transición de muscle up con banda"),
  exercise("plani-warmup-wrists", "Muñecas", "check"),
  exercise("plani-warmup-scapulae", "Escápulas"),
  exercise("plani-warmup-shoulders", "Hombros", "check"),
];
const item = (id: string, exerciseId: string) => ({
  id,
  exerciseId,
  block: "A",
  sets: 2,
  target: "5 reps",
  rest: 90,
  optional: false,
  notes: "",
  circuit: "",
});
const routine: Routine = {
  id: "routine-plani-d1",
  name: "Día 1",
  category: "pull",
  notes: "",
  items: [
    item("w1", "plani-warmup-wrists"),
    item("w2", "plani-warmup-scapulae"),
    item("w3", "plani-warmup-shoulders"),
    item("t", "plani-band-transition"),
    item("p", "pullup"),
    item("c", "chinup"),
  ],
};
function done(session: TrainingSession, startedAt: string) {
  session.id = startedAt;
  session.startedAt = startedAt;
  session.status = "completed";
  for (const i of session.items)
    for (const s of i.sets)
      Object.assign(s, { value: 5, weight: 0, done: true });
  return session;
}

test("variants merge into one exercise, keep history and variant, and run once", async () => {
  const owner = "merge-owner";
  await db.records.where("owner").equals(owner).delete();
  await db.meta.delete("variants-merged:" + owner);
  for (const e of old) await save(owner, "exercise", e);
  await save(owner, "routine", routine);
  const session = done(createSession(routine, old), "2026-12-01T10:00:00Z");
  session.items.find((i) => i.exercise.id === "chinup")!.progression =
    "Lastre 5 kg";
  await save(owner, "session", session);

  assert.ok((await mergeVariants(owner)) > 0);
  assert.equal(await mergeVariants(owner), 0);

  const all = await records(owner);
  const get = (id: string) => all.find((r) => r.id === id)!;
  for (const id of [
    "chinup",
    "calis-muscleup-rings",
    "plani-band-transition",
    "plani-warmup-wrists",
  ])
    assert.equal(get(id).deleted, true, id);
  assert.equal((get("pullup").data as Exercise).name, "Dominadas");
  assert.ok(
    (get("pullup").data as Exercise).aliases?.includes("Dominadas supinas"),
  );
  assert.equal(get("plani-warmup").deleted, false);

  const merged = get("routine-plani-d1").data as Routine;
  assert.deepEqual(
    merged.items.map((i) => [i.exerciseId, i.progression]),
    [
      ["plani-warmup", undefined],
      ["calis-muscleup-bar", "Transición con banda"],
      ["pullup", "Pronas"],
      ["pullup", "Supinas"],
    ],
  );

  const history = get(session.id).data as TrainingSession;
  assert.deepEqual(
    history.items
      .filter((i) => i.exercise.id === "pullup")
      .map((i) => [i.exercise.name, i.exercise.load, i.progression]),
    [
      ["Dominadas", "added", "Pronas"],
      ["Dominadas", "added", "Supinas · Lastre 5 kg"],
    ],
  );

  // A new session from the merged routine continues each variant's history.
  const exercises = all
    .filter((r) => r.kind === "exercise" && !r.deleted)
    .map((r) => r.data as Exercise);
  const next = createSession(merged, exercises);
  next.startedAt = "2026-12-08T10:00:00Z";
  const supinas = next.items.find((i) => i.progression === "Supinas")!;
  assert.equal(
    previousItem([history], next, {
      ...supinas,
      progression: "Supinas · Lastre 5 kg",
    })?.progression,
    "Supinas · Lastre 5 kg",
  );
  assert.equal(
    previousItem(
      [history],
      next,
      next.items.find((i) => i.progression === "Pronas")!,
    )?.progression,
    "Pronas",
  );
  assert.equal(
    exercisePoints([history], "calis-muscleup-bar", "Transición con banda")
      .points.length,
    1,
  );
});

test("a second device with merged data has nothing to change", async () => {
  const owner = "merge-owner";
  await db.meta.delete("variants-merged:" + owner);
  assert.equal(await mergeVariants(owner), 0);
});
