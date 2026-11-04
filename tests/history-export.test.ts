import { test } from "node:test";
import assert from "node:assert/strict";
import { historyReport, historyCsv, csvCell } from "../lib/history-export";
import { createSession, type Cardio } from "../lib/model";
import { seedExercises, seedRoutines } from "../lib/seeds";
function session() {
  const s = createSession(seedRoutines[0], seedExercises);
  s.id = "history";
  s.date = "2026-10-01";
  s.startedAt = "2026-11-01T12:00:00Z";
  s.finishedAt = s.startedAt;
  s.status = "completed";
  s.title = 'Clase, "especial"';
  s.notes = "Dos líneas\nCon acento: tirón";
  s.items = s.items.slice(0, 1);
  s.items[0].progression = "Tuck";
  s.items[0].exercise.load = "added";
  s.items[0].sets = [
    { id: "set1", value: 10, weight: 0, rir: 0, rpe: 8, done: true },
    {
      id: "set2",
      value: null,
      weight: null,
      rir: null,
      rpe: null,
      done: false,
    },
  ];
  return s;
}
const cardio: Cardio = {
  id: "run",
  activity: "run",
  date: "2026-10-02",
  durationSeconds: 1800,
  distanceKm: 5,
  rpe: 6,
  notes: "Trote",
};
test("history reports filter by the workout date, retain snapshots and exclude active sessions by default", () => {
  const old = session(),
    active = { ...session(), id: "active", status: "active" as const };
  const report = historyReport([old, active], [cardio], {
    from: "2026-10-01",
    to: "2026-10-02",
  });
  assert.equal(report.sessions.length, 1);
  assert.equal(report.cardio.length, 1);
  assert.equal(report.sessions[0].items[0].progression, "Tuck");
  assert.equal(report.sessions[0].items[0].sets[0].weight, 0);
  assert.equal(report.summary.completedSets, 1);
  assert.equal(report.summary.pendingSets, 1);
  assert.equal(report.summary.activeDays, 2);
  assert.equal(report.summary.cardioSeconds, 1800);
  assert.equal(
    historyReport([old, active], [], { includeActive: true }).summary
      .activeSessions,
    1,
  );
  assert.equal(
    historyReport([old], [cardio], { from: "2026-10-02", to: "2026-10-02" })
      .sessions.length,
    0,
  );
});
test("report validation handles empty periods and invalid ranges", () => {
  assert.equal(historyReport([], []).summary.sessions, 0);
  for (const options of [
    { from: "2026-02-30" },
    { to: "no-date" },
    { from: "2026-11-02", to: "2026-11-01" },
  ]) {
    assert.throws(() => historyReport([], [], options));
  }
  assert.equal(
    historyReport([session()], [], { from: "2026-12-01" }).sessions.length,
    0,
  );
});
test("CSV keeps one row per set or cardio activity, escapes notes and quotes, and retains zero", () => {
  const s = session();
  const csv = historyCsv(historyReport([s], [cardio]));
  assert.ok(csv.startsWith("\uFEFF"));
  assert.ok(csv.includes('"Clase, ""especial"""'));
  assert.ok(csv.includes('"Dos líneas\nCon acento: tirón"'));
  assert.ok(csv.includes('"Tuck"'));
  assert.ok(csv.includes('"1","10","0","0","8","true","false"'));
  assert.ok(csv.includes('"Correr","5","1800","Trote"'));
  assert.ok(csv.includes('"2","","","","","false","false"'));
  assert.equal(csvCell('=HYPERLINK("x")'), '"\'=HYPERLINK(""x"")"');
  assert.equal(csvCell(0), '"0"');
  assert.equal(csvCell(null), '""');
});
test("empty sessions and skipped exercises remain visible and skipped sets are not counted as performed", () => {
  const skipped = session();
  skipped.items[0].skipped = true;
  const empty = { ...session(), id: "empty", items: [] };
  const report = historyReport([skipped, empty], []);
  assert.equal(report.summary.completedSets, 0);
  assert.equal(report.summary.skippedExercises, 1);
  const csv = historyCsv(report);
  assert.ok(csv.includes('"empty"'));
  assert.ok(csv.includes('"true","true"'));
});
test("JSON report contains analysis data without arbitrary account or auth metadata", () => {
  const s = session();
  Object.assign(s, { owner: "account-private", access_token: "private-token" });
  const json = JSON.stringify(historyReport([s], []));
  assert.equal(json.includes("private-token"), false);
  assert.equal(json.includes("account-private"), false);
  const parsed = JSON.parse(json);
  assert.equal(parsed.format, "mi-entrenamiento-history");
  assert.equal(parsed.loadTypes.each, "kg por mancuerna");
  assert.equal(parsed.units.weight, "kg");
});
