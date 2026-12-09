import { calisthenicsAdditions } from "./calisthenics";
import type { Exercise, Routine, RoutineItem } from "./model";
import { seedExercises } from "./seeds";

// Plani semanal (muscle up > elbow lever > handstand). Reuses library exercises
// where they already exist so progress and history stay connected.
const ex = (
  id: string,
  name: string,
  group: string,
  unit: Exercise["unit"],
  load: Exercise["load"] = "none",
  notes = "",
): Exercise => ({ id: "plani-" + id, name, group, unit, load, notes });

export const planiNewExercises: Exercise[] = [
  ex(
    "warmup-wrists",
    "Muñecas · círculos y apoyos en flexión/extensión",
    "Entrada en calor",
    "check",
  ),
  ex(
    "warmup-scapulae",
    "Escápulas · colgado activo + retracciones",
    "Entrada en calor",
    "reps",
  ),
  ex(
    "warmup-shoulders",
    "Hombros con banda + 1 serie de transición liviana",
    "Entrada en calor",
    "check",
  ),
  ex(
    "band-transition",
    "Transición de muscle up con banda",
    "Skill · muscle up",
    "reps",
    "none",
    "Anotá el grosor de la banda en Variante / progresión. Cada semana, banda más fina.",
  ),
  ex(
    "false-grip-hang",
    "Colgado con false grip",
    "Agarre · muscle up",
    "seconds",
  ),
  ex("knees-to-chest", "Knees to chest exagerado", "Core · muscle up", "reps"),
  ex(
    "handstand",
    "Handstand",
    "Skill · equilibrio",
    "seconds",
    "none",
    "Anotá en Variante / progresión si fue en pared o libre.",
  ),
  ex("hammer-curl", "Curl martillo", "Bíceps", "reps", "each"),
  ex("cossack", "Cossack squat", "Piernas", "reps"),
  ex(
    "incline-db-press",
    "Press inclinado con mancuernas",
    "Empuje",
    "reps",
    "each",
  ),
  ex("pullover", "Pull over", "Empuje", "reps", "total"),
  ex("db-row", "Remo con mancuerna", "Tirón", "reps", "each"),
  ex("plank-protraction", "Plancha con protracción", "Core", "seconds"),
  ex(
    "false-grip-pullup",
    "Dominadas con false grip",
    "Tirón · muscle up",
    "reps",
  ),
  ex("face-pull", "Face pull con banda", "Hombros", "reps"),
];

// Existing exercises the plan uses: seeds and calisthenics library.
const reusedIds = [
  "calis-high-pullup",
  "calis-hanging-leg-raise",
  "calis-elbow-lever",
  "calis-muscleup-bar",
  "calis-l-sit",
  "dips",
  "triceps",
  "bulgarian",
  "goblet",
  "hollow",
  "pullup",
];
export const planiReusedExercises: Exercise[] = reusedIds.map((id) => {
  const found = [...seedExercises, ...calisthenicsAdditions].find(
    (e) => e.id === id,
  );
  if (!found) throw Error("Ejercicio de plantilla faltante: " + id);
  return found;
});

const EXPLOSIVE_REST = 150; // 2–3 min
const REST = 75; // 60–90 s
const WARMUP = "Entrada en calor · 8–10 min";

function builder(day: number) {
  let n = 0;
  return (
    exerciseId: string,
    sets: number,
    target: string,
    block: string,
    rest = REST,
    notes = "",
  ): RoutineItem => ({
    id: `plani-d${day}-item-${n++}`,
    exerciseId,
    sets,
    target,
    block,
    rest,
    notes,
    optional: false,
    circuit: "",
  });
}
function warmup(it: ReturnType<typeof builder>) {
  return [
    it("plani-warmup-wrists", 1, "Círculos y apoyos", WARMUP, 0),
    it("plani-warmup-scapulae", 2, "10 reps", WARMUP, 0),
    it("plani-warmup-shoulders", 1, "Banda + 1 serie liviana", WARMUP, 0),
  ];
}
const legs = "D – Piernas";
const core = "E – Core";

export const planiNotes = [
  "Objetivo: Muscle up > Elbow lever > Handstand. 3 días por semana, piernas todos los días.",
  "Descanso: 2–3' en muscle up y explosivos, 60–90\" en el resto.",
  "En lo explosivo cortá la serie cuando baja la velocidad.",
  "Calidad técnica > cantidad en el muscle up.",
  "Elbow lever: tuck (sin estirar piernas).",
  "Cada semana: +1 rep o +2,5 kg en fondos y mancuernas; en el muscle up, banda más fina.",
  "Si molestan codos o muñecas, bajá una serie de tríceps, fondos y skills ese día.",
].join("\n");

const d1 = builder(1);
const d2 = builder(2);
const d3 = builder(3);
const elbowNote = "Tuck, sin estirar piernas.";
const explosiveNote = "Cortá la serie cuando baja la velocidad.";

export const planiRoutines: Routine[] = [
  {
    id: "routine-plani-d1",
    name: "Día 1 · Tirón explosivo + transición",
    category: "pull",
    notes: planiNotes,
    items: [
      ...warmup(d1),
      d1(
        "calis-high-pullup",
        3,
        "3–5 reps",
        "A – Muscle up",
        EXPLOSIVE_REST,
        "Ancho de hombros. " + explosiveNote,
      ),
      d1(
        "plani-band-transition",
        3,
        "5 reps",
        "A – Muscle up",
        EXPLOSIVE_REST,
        'Pausa 1" arriba.',
      ),
      d1("plani-false-grip-hang", 2, "15–20 seg", "A – Muscle up"),
      d1("plani-knees-to-chest", 2, "8 reps", "A – Muscle up"),
      d1("plani-handstand", 3, "20–30 seg", "B – Skill"),
      d1("dips", 2, "8 reps", "C – Complementarios", REST, "Moderados."),
      d1("triceps", 2, "12 reps", "C – Complementarios"),
      d1("plani-hammer-curl", 2, "10–12 reps", "C – Complementarios"),
      d1("bulgarian", 2, "6–8 c/pierna", legs),
      d1("goblet", 2, "8–10 reps", legs, REST, "Tempo lento."),
      d1("plani-cossack", 2, "6 c/lado", legs),
      d1("hollow", 2, "20–30 seg", core),
      d1("calis-hanging-leg-raise", 2, "10 reps", core),
    ],
  },
  {
    id: "routine-plani-d2",
    name: "Día 2 · Empuje + elbow lever",
    category: "push",
    notes: planiNotes,
    items: [
      ...warmup(d2),
      d2("calis-elbow-lever", 4, "8–12 seg", "A – Skills", REST, elbowNote),
      d2("plani-handstand", 2, "20–30 seg", "A – Skills"),
      d2(
        "plani-band-transition",
        2,
        "5 reps",
        "A – Skills",
        REST,
        "Banda liviana.",
      ),
      d2(
        "dips",
        3,
        "5 reps",
        "B – Empuje fuerte",
        EXPLOSIVE_REST,
        "Con lastre.",
      ),
      d2("plani-incline-db-press", 2, "8–10 reps", "B – Empuje fuerte"),
      d2("triceps", 2, "10–12 reps", "B – Empuje fuerte"),
      d2("plani-pullover", 2, "10–12 reps", "B – Empuje fuerte"),
      d2("plani-db-row", 2, "8–10 c/lado", "C – Tirón"),
      d2("plani-hammer-curl", 2, "10–12 reps", "C – Tirón"),
      d2("goblet", 2, "12 reps", legs),
      d2("bulgarian", 2, "10 c/pierna", legs),
      d2("plani-cossack", 2, "8 c/lado", legs),
      d2("hollow", 2, "20–30 seg", core),
      d2("plani-plank-protraction", 2, "20 seg", core),
    ],
  },
  {
    id: "routine-plani-d3",
    name: "Día 3 · Muscle up completo + volumen",
    category: "full",
    notes: planiNotes,
    items: [
      ...warmup(d3),
      d3(
        "calis-muscleup-bar",
        4,
        "2–3 reps",
        "A – Muscle up",
        EXPLOSIVE_REST,
        "Completo o con banda. Calidad técnica > cantidad.",
      ),
      d3(
        "plani-false-grip-pullup",
        2,
        "5 reps",
        "A – Muscle up",
        EXPLOSIVE_REST,
      ),
      d3("plani-band-transition", 2, "5 reps", "A – Muscle up", EXPLOSIVE_REST),
      d3(
        "pullup",
        2,
        "6–8 reps",
        "A – Muscle up",
        EXPLOSIVE_REST,
        "Ancho de hombros.",
      ),
      d3("calis-elbow-lever", 3, "8–12 seg", "B – Skills", REST, elbowNote),
      d3("plani-handstand", 3, "30 seg", "B – Skills"),
      d3("plani-incline-db-press", 2, "10–12 reps", "C – Complementarios"),
      d3(
        "dips",
        2,
        "8–10 reps",
        "C – Complementarios",
        REST,
        "1–2 reps en reserva.",
      ),
      d3("plani-db-row", 2, "10 c/lado", "C – Complementarios"),
      d3("plani-face-pull", 2, "15 reps", "C – Complementarios"),
      d3("plani-cossack", 2, "8 c/lado", legs),
      d3("bulgarian", 2, "8 c/pierna", legs),
      d3("goblet", 2, "12 reps", legs),
      d3("hollow", 2, "20–30 seg", core),
      d3(
        "calis-l-sit",
        2,
        "10–15 seg",
        core,
        REST,
        "L-sit o elevaciones de piernas.",
      ),
    ],
  },
];
export const planiRoutineIds = planiRoutines.map((r) => r.id);
