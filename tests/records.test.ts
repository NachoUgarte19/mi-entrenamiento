import { test } from "node:test";
import assert from "node:assert/strict";
import { createSession } from "../lib/model";
import { seedExercises, seedRoutines } from "../lib/seeds";
import { bestMark, isRecord, weekProgress } from "../lib/progress";

const make = (id: string, date: string) => {
  const s = createSession(seedRoutines[0], seedExercises);
  s.id = id;
  s.status = "completed";
  s.date = date;
  s.startedAt = date + "T12:00:00Z";
  return s;
};

test("best mark and records by load type", () => {
  const old = make("old", "2026-09-01");
  old.items[0].exercise.load = "added";
  old.items[0].sets[0] = {
    ...old.items[0].sets[0],
    value: 8,
    weight: 10,
    done: true,
  };
  old.items[0].sets[1] = {
    ...old.items[0].sets[1],
    value: 12,
    weight: 5,
    done: true,
  };
  const now = make("now", "2026-09-08");
  now.items[0].exercise.load = "added";
  const best = bestMark([old, now], now, now.items[0]);
  assert.deepEqual(best, { weight: 10, value: 8 });
  const set = { value: 8, weight: 10, done: true };
  assert.equal(isRecord(set, best, "added"), false);
  assert.equal(isRecord({ ...set, value: 9 }, best, "added"), true);
  assert.equal(
    isRecord({ ...set, weight: 12.5, value: 3 }, best, "added"),
    true,
  );
  assert.equal(
    isRecord({ ...set, value: 20, done: false }, best, "added"),
    false,
  );
  // Asistencia: menos banda es mejor.
  assert.equal(
    isRecord({ value: 5, weight: 8, done: true }, best, "assistance"),
    true,
  );
  assert.equal(
    isRecord(
      { value: 15, weight: null, done: true },
      { value: 12, weight: null },
      "none",
    ),
    true,
  );
  // Sin historial o con otra variante no hay récord.
  assert.equal(bestMark([now], now, now.items[0]), null);
  now.items[0].progression = "tuck";
  assert.equal(bestMark([old, now], now, now.items[0]), null);
});

test("week progress counts distinct training days and streak of weeks", () => {
  const sessions = [
    // Semana del 31/8: 3 días → cumple.
    make("a", "2026-09-01"),
    make("b", "2026-09-03"),
    make("c", "2026-09-05"),
    // Semana del 7/9: 3 días (dos sesiones el mismo día cuentan uno).
    make("d", "2026-09-07"),
    make("e", "2026-09-07"),
    make("f", "2026-09-09"),
    make("g", "2026-09-11"),
    // Semana actual (14/9): 2 días.
    make("h", "2026-09-14"),
    make("i", "2026-09-15"),
  ];
  assert.deepEqual(
    { ...weekProgress(sessions, "2026-09-16"), dates: undefined },
    { done: 2, goal: 3, streak: 2, dates: undefined },
  );
  sessions.push(make("j", "2026-09-16"));
  assert.equal(weekProgress(sessions, "2026-09-16").streak, 3);
  const active = make("k", "2026-09-17");
  active.status = "active";
  assert.equal(weekProgress([...sessions, active], "2026-09-17").done, 3);
});
