import {
  cardioActivities,
  cardioSchema,
  sessionSchema,
  localDate,
  type Cardio,
  type TrainingSession,
} from "./model";

export type HistoryOptions = {
  from?: string;
  to?: string;
  includeActive?: boolean;
};
function checkDate(date: string) {
  const parsed = new Date(date + "T12:00:00");
  return (
    /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(parsed.getTime()) &&
    localDate(parsed) === date
  );
}
export function historyReport(
  sessions: TrainingSession[],
  cardio: Cardio[],
  options: HistoryOptions = {},
) {
  const from = options.from ?? "",
    to = options.to ?? "";
  if ((from && !checkDate(from)) || (to && !checkDate(to)))
    throw Error("Elegí fechas válidas.");
  if (from && to && from > to)
    throw Error("La fecha desde debe ser anterior o igual a la fecha hasta.");
  const inRange = (date: string) =>
    (!from || date >= from) && (!to || date <= to);
  const workouts = sessions
    .filter(
      (s) =>
        inRange(s.date) && (s.status === "completed" || options.includeActive),
    )
    .map((s) => sessionSchema.parse(s))
    .sort(
      (a, b) =>
        a.date.localeCompare(b.date) ||
        a.startedAt.localeCompare(b.startedAt) ||
        a.id.localeCompare(b.id),
    );
  const aerobic = cardio
    .filter((c) => inRange(c.date))
    .map((c) => cardioSchema.parse(c))
    .sort((a, b) => a.date.localeCompare(b.date) || a.id.localeCompare(b.id));
  const items = workouts.flatMap((s) => s.items);
  return {
    format: "mi-entrenamiento-history",
    version: 1,
    exportedAt: new Date().toISOString(),
    timeZone: Intl.DateTimeFormat().resolvedOptions().timeZone,
    period: {
      from: from || null,
      to: to || null,
      includeActive: Boolean(options.includeActive),
    },
    units: {
      reps: "repeticiones",
      seconds: "segundos",
      minutes: "minutos",
      check: "solo completar",
      weight: "kg",
      distance: "km",
      cardioDuration: "segundos",
    },
    loadTypes: {
      none: "sin carga",
      total: "kg totales",
      each: "kg por mancuerna",
      added: "lastre añadido",
      assistance: "kg de asistencia",
    },
    summary: {
      sessions: workouts.length,
      completedSessions: workouts.filter((s) => s.status === "completed")
        .length,
      activeSessions: workouts.filter((s) => s.status === "active").length,
      activeDays: new Set([
        ...workouts.map((s) => s.date),
        ...aerobic.map((c) => c.date),
      ]).size,
      completedSets: items
        .filter((i) => !i.skipped)
        .flatMap((i) => i.sets)
        .filter((s) => s.done).length,
      pendingSets: items
        .filter((i) => !i.skipped)
        .flatMap((i) => i.sets)
        .filter((s) => !s.done).length,
      skippedExercises: items.filter((i) => i.skipped).length,
      cardioActivities: aerobic.length,
      cardioSeconds: aerobic.reduce((n, c) => n + c.durationSeconds, 0),
      distanceKm: aerobic.reduce((n, c) => n + (c.distanceKm ?? 0), 0),
    },
    sessions: workouts,
    cardio: aerobic,
  };
}
export type HistoryReport = ReturnType<typeof historyReport>;
export function csvCell(value: string | number | boolean | null | undefined) {
  let text = value == null ? "" : String(value);
  if (typeof value === "string" && /^[\s\uFEFF]*[=+@-]/.test(text))
    text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}
export function historyCsv(report: HistoryReport) {
  const headers = [
    "fecha",
    "tipo",
    "sesion_id",
    "sesion",
    "estado_sesion",
    "ejercicio_id",
    "ejercicio",
    "variante",
    "unidad",
    "tipo_carga",
    "serie",
    "resultado",
    "kilos",
    "rir",
    "rpe",
    "serie_realizada",
    "ejercicio_omitido",
    "bloque",
    "objetivo",
    "descanso_seg",
    "circuito",
    "notas_ejercicio",
    "notas_bloque",
    "notas_sesion",
    "actividad_cardio",
    "distancia_km",
    "duracion_seg",
    "notas_cardio",
  ] as const;
  type Row = Partial<
    Record<(typeof headers)[number], string | number | boolean | null>
  >;
  const rows: Row[] = [];
  for (const session of report.sessions) {
    const base: Row = {
      fecha: session.date,
      tipo: "entrenamiento",
      sesion_id: session.id,
      sesion: session.title,
      estado_sesion: session.status,
      notas_sesion: session.notes,
    };
    if (!session.items.length) rows.push(base);
    for (const item of session.items) {
      const entry: Row = {
        ...base,
        ejercicio_id: item.exercise.id,
        ejercicio: item.exercise.name,
        variante: item.progression ?? "",
        unidad: item.exercise.unit,
        tipo_carga: item.exercise.load,
        ejercicio_omitido: item.skipped,
        bloque: item.block,
        objetivo: item.target,
        descanso_seg: item.rest,
        circuito: item.circuit,
        notas_ejercicio: item.exercise.notes,
        notas_bloque: item.notes,
      };
      if (!item.sets.length) rows.push(entry);
      item.sets.forEach((set, index) =>
        rows.push({
          ...entry,
          serie: index + 1,
          resultado: set.value,
          kilos: set.weight,
          rir: set.rir,
          rpe: set.rpe,
          serie_realizada: set.done,
        }),
      );
    }
  }
  for (const c of report.cardio)
    rows.push({
      fecha: c.date,
      tipo: "cardio",
      sesion_id: c.id,
      actividad_cardio: cardioActivities[c.activity],
      distancia_km: c.distanceKm,
      duracion_seg: c.durationSeconds,
      rpe: c.rpe,
      notas_cardio: c.notes,
    });
  rows.sort((a, b) => String(a.fecha).localeCompare(String(b.fecha)));
  return (
    "\uFEFF" +
    [
      headers.map(csvCell).join(","),
      ...rows.map((row) =>
        headers.map((header) => csvCell(row[header])).join(","),
      ),
    ].join("\r\n")
  );
}
