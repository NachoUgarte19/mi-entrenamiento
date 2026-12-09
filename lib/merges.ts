import { normalizeSearch } from "./exercise-search";
import type { Exercise, Routine, TrainingSession } from "./model";

// One exercise per movement: variants (equipment, grip, assistance, side…)
// live in "Variante / progresión" instead of being separate exercises.
// Progress, records and "última vez" already split by variant.
type Family = {
  into: string;
  name: string;
  /** Variant written on the kept exercise's own old records. */
  base: string;
  members: Record<string, string>;
  unit?: Exercise["unit"];
  notes?: string;
};

const variantNote = "Anotá la variante en Variante / progresión: ";

export const families: Family[] = [
  {
    into: "calis-muscleup-bar",
    name: "Muscle up",
    base: "Barra",
    members: {
      "calis-muscleup-rings": "Anillas",
      "plani-band-transition": "Transición con banda",
    },
    notes:
      variantNote +
      "barra, anillas, transición con banda (con el grosor de la banda), estricto o con impulso.",
  },
  {
    into: "calis-handstand-free",
    name: "Handstand",
    base: "Libre",
    members: { "calis-handstand-wall": "Pared", "plani-handstand": "" },
    notes: variantNote + "libre o en pared.",
  },
  {
    into: "calis-hspu-wall",
    name: "Handstand push-ups",
    base: "Pared",
    members: { "calis-hspu-free": "Libre" },
    notes: variantNote + "en pared o libres.",
  },
  {
    into: "pullup",
    name: "Dominadas",
    base: "Pronas",
    members: {
      chinup: "Supinas",
      "chest-bar": "Chest to bar",
      "commando-left": "Comando · izquierda",
      "commando-right": "Comando · derecha",
      "calis-negative-pullup": "Negativas",
      "calis-band-pullup": "Con banda",
      "calis-high-pullup": "Altas / explosivas",
      "calis-archer-pullup": "Arqueras",
      "plani-false-grip-pullup": "False grip",
    },
    notes:
      variantNote +
      "pronas, supinas, chest to bar, comando, negativas, con banda, altas, arqueras, false grip. Sin lastre: peso 0.",
  },
  {
    into: "dips",
    name: "Fondos",
    base: "Paralelas",
    members: {
      "dips-tempo": "Controlados",
      "calis-ring-dip": "Anillas",
      "calis-bar-dip": "Barra recta",
    },
    notes:
      variantNote +
      'paralelas, controlados (3" abajo, 2" pausa, subida explosiva), anillas o barra recta. Sin lastre: peso 0.',
  },
  {
    into: "calis-pushup",
    name: "Flexiones",
    base: "",
    members: {
      "calis-incline-pushup": "Inclinadas",
      "calis-decline-pushup": "Declinadas",
      diamond: "Diamante",
      "calis-archer-pushup": "Arqueras",
      "calis-explosive-pushup": "Explosivas",
      "calis-pseudo-planche-pushup": "Pseudo planche",
      "calis-ring-pushup": "Anillas",
    },
    notes:
      variantNote +
      "inclinadas, declinadas, diamante, arqueras, explosivas, pseudo planche o en anillas.",
  },
  {
    into: "pike",
    name: "Flexiones pino",
    base: "",
    members: { "calis-elevated-pike": "Pies elevados" },
  },
  {
    into: "calis-australian",
    name: "Remo invertido",
    base: "Barra",
    members: { "calis-ring-row": "Anillas" },
  },
  {
    into: "calis-support",
    name: "Soporte",
    base: "Paralelas",
    members: { "calis-ring-support": "Anillas" },
  },
  {
    into: "calis-dead-hang",
    name: "Colgado",
    base: "Pasivo",
    members: {
      "calis-active-hang": "Activo",
      "plani-false-grip-hang": "False grip",
    },
    notes: variantNote + "pasivo, activo o false grip.",
  },
  {
    into: "calis-hanging-leg-raise",
    name: "Elevaciones colgado",
    base: "Piernas extendidas",
    members: {
      knee: "Rodillas / knee to elbow",
      "calis-toes-to-bar": "Pies a la barra",
      "plani-knees-to-chest": "Knees to chest",
    },
  },
  {
    into: "calis-l-sit",
    name: "L-sit",
    base: "Piernas extendidas",
    members: { "mobility-15-l-sit": "Tuck / una pierna" },
  },
  {
    into: "calis-planche",
    name: "Planche",
    base: "",
    members: { "calis-planche-lean": "Lean" },
  },
  {
    into: "calis-air-squat",
    name: "Sentadillas sin carga",
    base: "",
    members: { "jump-squat": "Con salto" },
  },
  {
    into: "protraction",
    name: "Protracción escapular en plancha",
    base: "",
    members: { "plani-plank-protraction": "" },
    unit: "seconds",
  },
  {
    into: "plani-warmup",
    name: "Entrada en calor",
    base: "",
    members: {
      "plani-warmup-wrists": "",
      "plani-warmup-scapulae": "",
      "plani-warmup-shoulders": "",
    },
  },
];

const byMember = new Map<string, { family: Family; variant: string }>();
const byInto = new Map<string, Family>();
for (const family of families) {
  byInto.set(family.into, family);
  for (const [id, variant] of Object.entries(family.members))
    byMember.set(id, { family, variant });
}
export const WARMUP_ID = "plani-warmup";
export const isMergedAway = (id: string) => byMember.has(id);
export const mergeTarget = (id: string) => byMember.get(id)?.family.into ?? id;
export const isFamily = (id: string) => byInto.has(id);

/** Joins a variant with what was already written, without repeating it. */
export function withVariant(variant: string, progression?: string) {
  const current = progression?.trim() ?? "";
  if (!variant) return current || undefined;
  if (!current) return variant;
  if (normalizeSearch(current).includes(normalizeSearch(variant)))
    return current;
  return `${variant} · ${current}`;
}

/** The kept exercise, renamed and with the old names as search aliases. */
export function familyExercise(exercise: Exercise, all: Exercise[] = []) {
  const family = byInto.get(exercise.id);
  if (!family) return exercise;
  const memberNames = all
    .filter((e) => byMember.get(e.id)?.family === family)
    .flatMap((e) => [e.name, ...(e.aliases ?? [])]);
  const names = [exercise.name, ...(exercise.aliases ?? []), ...memberNames];
  const seen = new Set([normalizeSearch(family.name)]);
  const aliases = names.filter((n) => {
    const key = normalizeSearch(n);
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  return {
    ...exercise,
    name: family.name,
    aliases: aliases.slice(0, 30),
    unit: family.unit ?? exercise.unit,
    notes: family.notes ?? exercise.notes,
  };
}

/** Catalog without variant duplicates, ready for new accounts. */
export function mergeCatalog(exercises: Exercise[]) {
  return exercises
    .filter((e) => !isMergedAway(e.id))
    .map((e) => familyExercise(e, exercises));
}

/** Points routine items to the kept exercise, writing the variant.
 * `first` also writes the base variant on the kept exercise's items. */
export function mergeRoutine(routine: Routine, first = true): Routine {
  let warmup = false;
  const items = routine.items.flatMap((item) => {
    const member = byMember.get(item.exerciseId);
    if (member?.family.into === WARMUP_ID || item.exerciseId === WARMUP_ID) {
      if (warmup) return [];
      warmup = true;
      return member
        ? [
            {
              ...item,
              exerciseId: WARMUP_ID,
              sets: 1,
              target: "8–10 min",
              rest: 0,
            },
          ]
        : [item];
    }
    if (member)
      return [
        {
          ...item,
          exerciseId: member.family.into,
          progression: withVariant(member.variant, item.progression),
        },
      ];
    const family = byInto.get(item.exerciseId);
    if (first && family?.base && !item.progression)
      return [{ ...item, progression: family.base }];
    return [item];
  });
  return { ...routine, items };
}

/** Same for a recorded session: the exercise snapshot keeps its unit and load,
 * so old marks stay comparable only with their own variant. */
export function mergeSession(
  session: TrainingSession,
  first = true,
): TrainingSession {
  return {
    ...session,
    items: session.items.map((item) => {
      const member = byMember.get(item.exercise.id);
      if (member)
        return {
          ...item,
          exercise: {
            ...item.exercise,
            id: member.family.into,
            name: member.family.name,
          },
          progression: withVariant(member.variant, item.progression),
        };
      const family = byInto.get(item.exercise.id);
      if (first && family)
        return {
          ...item,
          exercise: { ...item.exercise, name: family.name },
          // Only when empty: an item merged on another device already has one.
          progression: item.progression?.trim()
            ? item.progression
            : withVariant(family.base),
        };
      return item;
    }),
  };
}
