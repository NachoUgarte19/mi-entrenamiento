import { missingCalisthenics } from "./calisthenics-library";
import Dexie, { type Table } from "dexie";
import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import {
  type CloudRecord,
  type Kind,
  type LocalRecord,
  type Payload,
  type Exercise,
  type Routine,
  type TrainingSession,
  uid,
  validatePayload,
} from "./model";
import { seedExercises, seedRoutines } from "./seeds";
import {
  familyExercise,
  isFamily,
  isMergedAway,
  mergeRoutine,
  mergeSession,
  mergeTarget,
} from "./merges";
import { mobilityExercises, mobilityRoutine } from "./mobility";
import {
  planiNewExercises,
  planiReusedExercises,
  planiRoutineIds,
  planiRoutines,
} from "./plani";

class TrainingDB extends Dexie {
  records!: Table<LocalRecord, [string, string]>;
  meta!: Table<{ key: string; value: string }, string>;
  constructor() {
    super("mi-entrenamiento-v1");
    this.version(1).stores({ records: "[owner+id],owner,kind", meta: "key" });
  }
}
export const db = new TrainingDB();
export const LOCAL_OWNER = "device";
export function cloudConfigured() {
  return Boolean(
    process.env.NEXT_PUBLIC_SUPABASE_URL &&
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  );
}
let client: SupabaseClient | null = null;
export function supabase() {
  if (!cloudConfigured()) return null;
  return (client ??= createClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    },
  ));
}
export const STORE_EVENT = "training-data-changed";
let channel: BroadcastChannel | undefined;
export function watchStore(callback: () => void) {
  if (!channel && typeof BroadcastChannel !== "undefined") {
    channel = new BroadcastChannel("training-data");
    channel.onmessage = () => window.dispatchEvent(new Event(STORE_EVENT));
  }
  window.addEventListener(STORE_EVENT, callback);
  return () => window.removeEventListener(STORE_EVENT, callback);
}
function notify() {
  window.dispatchEvent(new Event(STORE_EVENT));
  channel?.postMessage("changed");
}
export async function records(owner: string) {
  return db.records.where("owner").equals(owner).toArray();
}
export async function save(
  owner: string,
  kind: Kind,
  data: Payload,
  deleted = false,
) {
  const checked = validatePayload(kind, data);
  await db.transaction("rw", db.records, async () => {
    const old = await db.records.get([owner, checked.id]);
    await db.records.put({
      owner,
      id: checked.id,
      kind,
      data: checked,
      revision: old?.revision ?? 0,
      dirty: true,
      mutation: uid(),
      deleted,
      conflict: old?.conflict,
    });
  });
  notify();
}
/** Sessions imported from the old Excel log use ids starting with this. */
export const EXCEL_PREFIX = "excel-";
/** Marks every session imported from the Excel as deleted (syncs like any delete). */
export async function removeExcelImport(owner: string) {
  let count = 0;
  await db.transaction("rw", db.records, async () => {
    const rows = await db.records.where("owner").equals(owner).toArray();
    for (const r of rows) {
      if (r.kind !== "session" || r.deleted || !r.id.startsWith(EXCEL_PREFIX))
        continue;
      await db.records.put({
        ...r,
        deleted: true,
        dirty: true,
        mutation: uid(),
      });
      count++;
    }
  });
  notify();
  return count;
}
export async function importRecords(
  owner: string,
  items: { kind: Kind; data: Payload }[],
) {
  await db.transaction("rw", db.records, async () => {
    for (const item of items) {
      const data = validatePayload(item.kind, item.data),
        old = await db.records.get([owner, data.id]);
      await db.records.put({
        owner,
        id: data.id,
        kind: item.kind,
        data,
        revision: old?.revision ?? 0,
        deleted: false,
        dirty: true,
        mutation: uid(),
        conflict: old?.conflict,
      });
    }
  });
  notify();
}
function decodeCloud(row: Record<string, unknown>): CloudRecord {
  const kind = row.kind as Kind;
  if (!["exercise", "routine", "plan", "session", "cardio"].includes(kind))
    throw Error("La nube devolvió un tipo de registro desconocido.");
  return {
    id: String(row.id),
    kind,
    data: validatePayload(kind, row.data),
    revision: Number(row.revision),
    deleted: Boolean(row.deleted),
  };
}
async function pull(owner: string) {
  const api = supabase();
  if (!api) return;
  let from = 0;
  while (true) {
    const { data, error } = await api
      .from("training_records")
      .select("id,kind,data,revision,deleted")
      .eq("owner_id", owner)
      .order("id")
      .range(from, from + 499);
    if (error) throw error;
    await db.transaction("rw", db.records, async () => {
      for (const raw of data ?? []) {
        const remote = decodeCloud(raw),
          local = await db.records.get([owner, remote.id]);
        if (!local || (!local.dirty && remote.revision > local.revision)) {
          await db.records.put({
            ...remote,
            owner,
            dirty: false,
            mutation: uid(),
          });
        }
      }
    });
    if ((data?.length ?? 0) < 500) break;
    from += 500;
  }
}
export async function prepare(owner: string) {
  if (await db.meta.get("initialized:" + owner)) {
    if (owner === LOCAL_OWNER) await mergeVariants(owner);
    return;
  }
  if (owner !== LOCAL_OWNER) {
    if (!navigator.onLine)
      throw Error(
        "Conectate una vez para cargar tu cuenta en este dispositivo.",
      );
    await pull(owner);
  }
  await db.transaction("rw", db.records, db.meta, async () => {
    if (await db.meta.get("initialized:" + owner)) return;
    if (
      owner !== LOCAL_OWNER &&
      !(await db.records.where("owner").equals(owner).count())
    )
      await db.meta.put({ key: "onboarding:" + owner, value: "pending" });
    for (const [kind, seeds] of owner === LOCAL_OWNER
      ? ([
          ["exercise", seedExercises],
          ["routine", seedRoutines],
        ] as const)
      : []) {
      for (const data of seeds) {
        if (!(await db.records.get([owner, data.id])))
          await db.records.put({
            owner,
            id: data.id,
            kind,
            data,
            revision: 0,
            deleted: false,
            dirty: true,
            mutation: uid(),
          });
      }
    }
    await db.meta.put({ key: "initialized:" + owner, value: "1" });
  });
  if (owner === LOCAL_OWNER) await mergeVariants(owner);
  notify();
}

// Exercises the app ships with, merged, to restore a kept exercise if needed.
const knownExercises = () => [...seedExercises, ...planiNewExercises];

/** Moves records of variant exercises onto the kept exercise of their family,
 * writing the variant, so history and progress stay connected. Repeatable. */
export async function mergeVariants(owner: string) {
  const key = "variants-merged:" + owner;
  let changed = 0;
  await db.transaction("rw", db.records, db.meta, async () => {
    const first = !(await db.meta.get(key));
    const all = await db.records.where("owner").equals(owner).toArray();
    const write = async (
      record: LocalRecord,
      data: Payload,
      deleted = record.deleted,
    ) => {
      await db.records.put({
        ...record,
        data: validatePayload(record.kind, data),
        deleted,
        dirty: true,
        mutation: uid(),
      });
      changed++;
    };
    const same = (a: unknown, b: unknown) =>
      JSON.stringify(a) === JSON.stringify(b);
    const needed = new Set<string>();
    for (const record of all) {
      if (record.deleted || record.conflict) continue;
      if (record.kind === "routine") {
        const routine = record.data as Routine;
        routine.items
          .filter((i) => isMergedAway(i.exerciseId))
          .forEach((i) => needed.add(mergeTarget(i.exerciseId)));
        const merged = mergeRoutine(routine, first);
        if (!same(merged, routine)) await write(record, merged);
      } else if (record.kind === "session") {
        const session = record.data as TrainingSession;
        const merged = mergeSession(session, first);
        if (!same(merged, session)) await write(record, merged);
      } else if (record.kind === "exercise" && isMergedAway(record.id)) {
        needed.add(mergeTarget(record.id));
        await write(record, record.data, true);
      }
    }
    const exercises = all
      .filter((r) => r.kind === "exercise")
      .map((r) => r.data as Exercise);
    for (const id of new Set([
      ...needed,
      ...(first ? all.filter((r) => isFamily(r.id)).map((r) => r.id) : []),
    ])) {
      if (!isFamily(id)) continue;
      const record = all.find((r) => r.id === id);
      if (record?.conflict) continue;
      if (record && !record.deleted) {
        if (!first) continue;
        const renamed = familyExercise(record.data as Exercise, exercises);
        if (!same(renamed, record.data)) await write(record, renamed);
        continue;
      }
      const known = knownExercises().find((e) => e.id === id);
      if (!known) continue;
      const data = familyExercise(known, exercises);
      await db.records.put({
        owner,
        id,
        kind: "exercise",
        data: validatePayload("exercise", data),
        revision: record?.revision ?? 0,
        dirty: true,
        deleted: false,
        mutation: uid(),
      });
      changed++;
    }
    await db.meta.put({ key, value: "1" });
  });
  if (changed) notify();
  return changed;
}
const running = new Map<string, Promise<void>>();
export function synchronize(owner: string) {
  if (owner === LOCAL_OWNER || !navigator.onLine || !supabase())
    return Promise.resolve();
  if (running.has(owner)) return running.get(owner)!;
  const task = (async () => {
    await push(owner);
    await pull(owner);
    // After pulling, so a second device sees the first one's merge and has nothing to do.
    if (await mergeVariants(owner)) await push(owner);
    notify();
  })().finally(() => running.delete(owner));
  running.set(owner, task);
  return task;
}
async function push(owner: string) {
  {
    for (const local of (await records(owner)).filter(
      (r) => r.dirty && !r.conflict,
    )) {
      const { data, error } = await supabase()!.rpc("apply_training_record", {
        record_id: local.id,
        record_kind: local.kind,
        record_data: local.data,
        is_deleted: local.deleted,
        expected_revision: local.revision,
        mutation_id: local.mutation,
      });
      if (error) throw error;
      const remote = decodeCloud(data.record);
      await db.transaction("rw", db.records, async () => {
        const current = await db.records.get([owner, local.id]);
        if (!current) return;
        if (!data.ok) {
          await db.records.put({ ...current, conflict: remote });
          return;
        }
        // A save during the request stays pending, based on the revision just accepted.
        await db.records.put({
          ...current,
          revision: remote.revision,
          dirty: current.mutation !== local.mutation,
          conflict: undefined,
        });
      });
    }
  }
}
export async function resolveConflict(
  owner: string,
  id: string,
  use: "local" | "cloud",
) {
  await db.transaction("rw", db.records, async () => {
    const record = await db.records.get([owner, id]);
    if (!record?.conflict) return;
    const remote = record.conflict;
    if (use === "cloud")
      await db.records.put({ ...remote, owner, dirty: false, mutation: uid() });
    else
      await db.records.put({
        ...record,
        revision: remote.revision,
        dirty: true,
        mutation: uid(),
        conflict: undefined,
      });
  });
  notify();
}

export async function needsOnboarding(owner: string) {
  return (await db.meta.get("onboarding:" + owner))?.value === "pending";
}
export async function chooseStart(owner: string, templates: boolean) {
  await db.transaction("rw", db.records, db.meta, async () => {
    if (templates)
      for (const [kind, seeds] of [
        ["exercise", seedExercises],
        ["routine", seedRoutines],
      ] as const) {
        for (const data of seeds)
          if (!(await db.records.get([owner, data.id])))
            await db.records.put({
              owner,
              id: data.id,
              kind,
              data,
              revision: 0,
              dirty: true,
              deleted: false,
              mutation: uid(),
            });
      }
    await db.meta.put({ key: "onboarding:" + owner, value: "done" });
  });
  notify();
}

// Existing accounts can add the template without replacing customized exercises.
export async function addMobilityRoutine(owner: string) {
  const entries = [
    ...mobilityExercises.map((data) => ({ kind: "exercise" as const, data })),
    ...seedExercises
      .filter(
        (e) =>
          !e.id.startsWith("mobility-15-") &&
          mobilityRoutine.items.some((i) => i.exerciseId === e.id),
      )
      .map((data) => ({ kind: "exercise" as const, data })),
    { kind: "routine" as const, data: mobilityRoutine },
  ];
  await db.transaction("rw", db.records, async () => {
    for (const entry of entries) {
      const data = validatePayload(entry.kind, entry.data);
      const old = await db.records.get([owner, data.id]);
      if (old && !old.deleted) continue;
      await db.records.put({
        owner,
        id: data.id,
        kind: entry.kind,
        data,
        revision: old?.revision ?? 0,
        dirty: true,
        deleted: false,
        mutation: uid(),
        conflict: old?.conflict,
      });
    }
  });
  notify();
}

export async function addCalisthenicsLibrary(owner: string) {
  let added = 0;
  await db.transaction("rw", db.records, async () => {
    const existing = await db.records.where("owner").equals(owner).toArray();
    for (const exercise of missingCalisthenics(existing)) {
      const data = validatePayload("exercise", exercise);
      await db.records.put({
        owner,
        id: data.id,
        kind: "exercise",
        data,
        revision: 0,
        dirty: true,
        deleted: false,
        mutation: uid(),
      });
      added++;
    }
  });
  notify();
  return added;
}

// Adds the weekly plan and moves every other routine to "Rutinas anteriores".
// Keeps customized exercises; restores a deleted one only if the plan needs it.
export async function addPlaniRoutines(owner: string) {
  const entries = [
    ...planiNewExercises.map((data) => ({ kind: "exercise" as const, data })),
    ...planiReusedExercises.map((data) => ({
      kind: "exercise" as const,
      data,
    })),
    ...planiRoutines.map((data) => ({ kind: "routine" as const, data })),
  ];
  let archived = 0;
  await db.transaction("rw", db.records, async () => {
    for (const entry of entries) {
      const data = validatePayload(entry.kind, entry.data);
      const old = await db.records.get([owner, data.id]);
      if (old && !old.deleted) continue;
      await db.records.put({
        owner,
        id: data.id,
        kind: entry.kind,
        data,
        revision: old?.revision ?? 0,
        dirty: true,
        deleted: false,
        mutation: uid(),
        conflict: old?.conflict,
      });
    }
    const others = await db.records.where("owner").equals(owner).toArray();
    for (const record of others) {
      if (
        record.kind !== "routine" ||
        record.deleted ||
        planiRoutineIds.includes(record.id) ||
        (record.data as Routine).archived
      )
        continue;
      await db.records.put({
        ...record,
        data: { ...(record.data as Routine), archived: true },
        dirty: true,
        mutation: uid(),
      });
      archived++;
    }
  });
  notify();
  return archived;
}
