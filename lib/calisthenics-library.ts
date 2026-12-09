import type { Exercise, LocalRecord } from "./model";
import { seedExercises } from "./seeds";
import { calisthenicsAliases } from "./calisthenics";
import { normalizeSearch } from "./exercise-search";
const existingBasics = new Set([
  "hollow",
  "bolitas",
  "archer",
  "espinales",
  "retraction",
  "chest-bar",
  "chinup",
  "l-up",
  "knee",
  "plank",
  "protraction",
  "dips-tempo",
  "dips",
  "diamond",
  "pullup",
  "pike",
  "commando-left",
  "commando-right",
  "wall-sit",
  "jump-squat",
]);
// Seeds already include the calisthenics additions, merged by family.
export const calisthenicsCatalog: Exercise[] = seedExercises.filter(
  (e) => existingBasics.has(e.id) || e.id.startsWith("calis-"),
);
function keys(exercise: Exercise) {
  return [
    exercise.name,
    ...(exercise.aliases ?? []),
    ...(calisthenicsAliases[exercise.id] ?? []),
  ]
    .map((name) => normalizeSearch(name).replace(/[^\p{L}\p{N}]/gu, ""))
    .filter(Boolean);
}
export function missingCalisthenics(records: LocalRecord[]) {
  const ids = new Set(records.map((r) => r.id));
  const names = new Set(
    records
      .filter((r) => r.kind === "exercise" && !r.deleted)
      .flatMap((r) => keys(r.data as Exercise)),
  );
  const missing: Exercise[] = [];
  for (const exercise of calisthenicsCatalog) {
    const aliases = keys(exercise);
    if (ids.has(exercise.id) || aliases.some((name) => names.has(name)))
      continue;
    missing.push(exercise);
    ids.add(exercise.id);
    aliases.forEach((name) => names.add(name));
  }
  return missing;
}
