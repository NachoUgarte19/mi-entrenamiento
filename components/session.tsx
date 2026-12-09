"use client";
import { useEffect, useRef, useState } from "react";
import {
  ArrowLeft,
  ArrowRight,
  Check,
  Plus,
  Timer,
  Trophy,
  X,
} from "lucide-react";
import {
  canComplete,
  prettyDate,
  makeSessionItem,
  uid,
  type Exercise,
  type SessionItem,
  type TrainingSession,
  type TrainingSet,
} from "@/lib/model";
import {
  bestMark,
  isRecord,
  previousItem,
  repeatPrevious,
} from "@/lib/progress";
import { Button } from "./ui/button";
import { DecimalInput } from "./decimal-input";
import { formatDecimal } from "@/lib/decimal";
import { Modal } from "./ui/modal";
import { SearchPicker } from "./search-picker";
import { ProgressionField } from "./progression-field";
import { ExerciseEditor } from "./editors";

const units = {
  reps: "Reps",
  seconds: "Segundos",
  minutes: "Minutos",
  check: "Completado",
};
const loads = {
  none: "",
  total: "Kg totales",
  each: "Kg por mancuerna",
  added: "Lastre (kg)",
  assistance: "Asistencia (kg)",
};
export function SessionView({
  initial,
  exercises,
  onSaveExercise,
  history,
  onSave,
  onBack,
  onFinish,
}: {
  initial: TrainingSession;
  exercises: Exercise[];
  onSaveExercise: (exercise: Exercise) => Promise<void>;
  history: TrainingSession[];
  onSave: (s: TrainingSession) => Promise<void>;
  onBack: () => void;
  onFinish: () => void;
}) {
  const [session, setSession] = useState(initial),
    [index, setIndex] = useState(0),
    [saving, setSaving] = useState(false),
    [error, setError] = useState(""),
    [add, setAdd] = useState(false),
    [newExercise, setNewExercise] = useState<string | null>(null),
    [confirm, setConfirm] = useState(false),
    [timerEnd, setTimerEnd] = useState<number | null>(null),
    [remaining, setRemaining] = useState(0),
    [timerDone, setTimerDone] = useState(false),
    [autoRest, setAutoRest] = useState(true),
    [repeatConfirm, setRepeatConfirm] = useState(false);
  const current = useRef(session),
    queue = useRef(Promise.resolve()),
    pending = useRef(0),
    failed = useRef(false);
  const readonly = session.status === "completed";
  function update(next: TrainingSession) {
    current.current = next;
    setSession(next);
    pending.current++;
    setSaving(true);
    failed.current = false;
    setError("");
    queue.current = queue.current
      .catch(() => {})
      .then(() => onSave(next))
      .catch(() => {
        failed.current = true;
        setError(
          "No se pudo guardar. Reintentá antes de salir de esta sesión.",
        );
      })
      .finally(() => {
        pending.current--;
        if (!pending.current) setSaving(false);
      });
  }
  function itemUpdate(item: SessionItem) {
    update({
      ...current.current,
      items: current.current.items.map((x) => (x.id === item.id ? item : x)),
    });
  }
  function setUpdate(id: string, patch: Partial<TrainingSet>) {
    const item = current.current.items[index];
    itemUpdate({
      ...item,
      sets: item.sets.map((s) => (s.id === id ? { ...s, ...patch } : s)),
    });
  }
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (pending.current || failed.current) {
        e.preventDefault();
      }
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, []);
  useEffect(() => {
    if (!timerEnd) return;
    const tick = () => {
      const seconds = Math.max(0, Math.ceil((timerEnd - Date.now()) / 1000));
      setRemaining(seconds);
      if (!seconds) {
        setTimerEnd(null);
        setTimerDone(true);
        navigator.vibrate?.(150);
      }
    };
    tick();
    const timer = setInterval(tick, 250);
    return () => clearInterval(timer);
  }, [timerEnd]);
  const item = session.items[index];
  const done = session.items
    .flatMap((i) => i.sets)
    .filter((s) => s.done).length;
  const total = session.items
    .filter((i) => !i.skipped)
    .flatMap((i) => i.sets).length;
  const previous = item ? previousItem(history, session, item) : undefined;
  const best = item ? bestMark(history, session, item) : null;
  const leave = async () => {
    await queue.current;
    if (!failed.current) onBack();
  };
  function addExercise(exercise: Exercise) {
    const next = makeSessionItem(
      {
        id: uid(),
        exerciseId: exercise.id,
        sets: 3,
        target: "Libre",
        block: "Agregado en sesión",
        rest: 90,
        optional: false,
        notes: "",
        circuit: "",
      },
      exercise,
    );
    const items = [...current.current.items, next];
    update({ ...current.current, items });
    setIndex(items.length - 1);
    setAdd(false);
  }
  async function finish() {
    await queue.current;
    if (failed.current) return;
    setSaving(true);
    try {
      const next = {
        ...current.current,
        status: "completed" as const,
        finishedAt: new Date().toISOString(),
      };
      await onSave(next);
      setSession(next);
      current.current = next;
      onFinish();
    } catch {
      setError("No se pudo finalizar. Tus series siguen en esta sesión.");
    } finally {
      setSaving(false);
    }
  }
  return (
    <div className="session-view">
      {repeatConfirm && previous && item && (
        <Modal
          title="Usar valores anteriores"
          description="Se reemplazarán los valores de las series pendientes que tengan una serie anterior equivalente. Las completadas se conservan; ninguna se marcará realizada automáticamente."
          onClose={() => setRepeatConfirm(false)}
        >
          <Button
            onClick={() => {
              itemUpdate(repeatPrevious(item, previous));
              setRepeatConfirm(false);
            }}
          >
            Precargar series pendientes
          </Button>
        </Modal>
      )}
      <Button variant="ghost" onClick={leave}>
        <ArrowLeft size={17} />
        Volver
      </Button>
      <div className="section-heading">
        <span className={"badge " + session.category}>
          {readonly ? "Historial" : "En curso"}
        </span>
        <span role="status" className="save-state">
          {saving
            ? "Guardando…"
            : error
              ? "Pendiente de guardar"
              : "Guardado en el dispositivo"}
        </span>
      </div>
      <h1>{session.title}</h1>
      <p className="muted session-date">{prettyDate(session.date)}</p>
      <div className="section-heading">
        <span className="muted">
          {done} de {total} series completadas
        </span>
      </div>
      <progress
        max={Math.max(total, 1)}
        value={done}
        aria-label="Series completadas"
      />
      {error && (
        <div className="error" role="alert">
          {error}
          {failed.current && (
            <Button variant="secondary" onClick={() => update(current.current)}>
              Reintentar guardado
            </Button>
          )}
        </div>
      )}
      {item ? (
        <>
          <div className="exercise-picker">
            <SearchPicker
              label={"Ejercicio " + (index + 1) + " de " + session.items.length}
              options={session.items.map((item, n) => ({
                id: String(n),
                name: item.exercise.name,
                detail: item.skipped ? "Omitido" : item.block,
              }))}
              value={String(index)}
              onSelect={(id) => setIndex(Number(id))}
              placeholder="Buscar en esta sesión…"
            />
          </div>
          <section className="panel exercise-panel">
            <div className="eyebrow">
              {item.block}
              {item.optional ? " · opcional" : ""}
            </div>
            <h2>{item.exercise.name}</h2>
            <p className="muted">
              {item.sets.length} {item.sets.length === 1 ? "serie" : "series"} ·{" "}
              {item.target}
            </p>
            {item.circuit && (
              <p className="circuit-label">
                {item.circuit} · alterná ejercicios por ronda
              </p>
            )}
            {previous && (
              <p className="previous">
                Última vez ({previous.progression || "sin variante registrada"}
                ):{" "}
                {previous.sets
                  .filter((s) => s.done)
                  .map(
                    (s) =>
                      `${s.value === null ? "✓" : formatDecimal(s.value)}${s.weight !== null ? ` (${formatDecimal(s.weight)} kg)` : ""}${s.rir !== null ? ` · RIR ${s.rir}` : ""}${s.rpe !== null ? ` · RPE ${s.rpe}` : ""}`,
                  )
                  .join(" / ")}{" "}
                {units[item.exercise.unit].toLowerCase()}
              </p>
            )}
            {best && (
              <p className="best-mark">
                <Trophy size={14} />
                Tu mejor marca: {formatDecimal(best.value!)}{" "}
                {units[item.exercise.unit].toLowerCase()}
                {best.weight !== null
                  ? ` con ${formatDecimal(best.weight)} kg`
                  : ""}
              </p>
            )}
            {previous && !readonly && !item.skipped && (
              <Button
                variant="secondary"
                onClick={() => setRepeatConfirm(true)}
              >
                Usar valores anteriores
              </Button>
            )}
            {item.skipped ? (
              <div className="empty compact">
                <p>Ejercicio omitido en esta sesión.</p>
                {!readonly && (
                  <Button
                    variant="secondary"
                    onClick={() => itemUpdate({ ...item, skipped: false })}
                  >
                    Volver a incluir
                  </Button>
                )}
              </div>
            ) : (
              <div className="sets">
                {item.sets.map((set, n) => (
                  <div
                    key={set.id}
                    className={"set-container " + (set.done ? "is-done" : "")}
                  >
                    <div
                      className={
                        "set-row " +
                        (item.exercise.load !== "none" ? "weighted" : "")
                      }
                    >
                      <span className="set-number">{n + 1}</span>
                      {item.exercise.unit === "check" ? (
                        <span>Completar</span>
                      ) : (
                        <label>
                          {units[item.exercise.unit]}
                          <DecimalInput
                            aria-label={`Serie ${n + 1}, ${units[item.exercise.unit]}`}
                            max={100000}
                            integer={item.exercise.unit === "reps"}
                            disabled={readonly}
                            placeholder="—"
                            value={set.value}
                            onValueChange={(value) =>
                              setUpdate(set.id, { value, done: false })
                            }
                          />
                        </label>
                      )}
                      {item.exercise.load !== "none" && (
                        <label>
                          {loads[item.exercise.load]}
                          <DecimalInput
                            aria-label={`Serie ${n + 1}, kilos`}
                            max={2000}
                            disabled={readonly}
                            value={set.weight}
                            placeholder={
                              item.exercise.load === "added" ? "0" : "—"
                            }
                            onValueChange={(weight) =>
                              setUpdate(set.id, { weight, done: false })
                            }
                          />
                        </label>
                      )}
                      <Button
                        size="icon"
                        variant={set.done ? "default" : "secondary"}
                        disabled={readonly}
                        aria-label={`${set.done ? "Desmarcar" : "Completar"} serie ${n + 1}`}
                        aria-pressed={set.done}
                        onClick={() => {
                          // Sin lastre: el campo vacío de lastre cuenta como 0 kg.
                          const bodyweight =
                            !set.done &&
                            item.exercise.load === "added" &&
                            set.weight === null;
                          const checked = bodyweight
                            ? { ...set, weight: 0 }
                            : set;
                          if (
                            !set.done &&
                            !canComplete(checked, item.exercise)
                          ) {
                            setError(
                              item.exercise.load === "none"
                                ? "Cargá las repeticiones o el tiempo antes de completar la serie."
                                : "Cargá el resultado y la carga. Para peso corporal sin lastre, ingresá 0 kg.",
                            );
                            requestAnimationFrame(() =>
                              document
                                .querySelector('.session-view > [role="alert"]')
                                ?.scrollIntoView({ block: "nearest" }),
                            );
                            return;
                          }
                          setError("");
                          setUpdate(set.id, {
                            done: !set.done,
                            ...(bodyweight ? { weight: 0 } : {}),
                          });
                          if (!set.done && autoRest && item.rest > 0) {
                            setTimerDone(false);
                            setTimerEnd(Date.now() + item.rest * 1000);
                          }
                        }}
                      >
                        <Check size={20} />
                      </Button>
                    </div>
                    {isRecord(set, best, item.exercise.load) && (
                      <p className="record-badge" role="status">
                        <Trophy size={14} />
                        ¡Nuevo récord personal!
                      </p>
                    )}
                    <details className="effort">
                      <summary>
                        RIR / RPE{" "}
                        {set.rir !== null || set.rpe !== null
                          ? `· ${set.rir ?? "—"} / ${set.rpe ?? "—"}`
                          : "· opcional"}
                      </summary>
                      <div className="two-fields">
                        <label>
                          RIR
                          <input
                            aria-label={`Serie ${n + 1}, RIR`}
                            type="number"
                            inputMode="numeric"
                            min={0}
                            max={20}
                            disabled={readonly}
                            value={set.rir ?? ""}
                            placeholder="—"
                            onChange={(e) => {
                              if (e.target.validity.valid)
                                setUpdate(set.id, {
                                  rir:
                                    e.target.value === ""
                                      ? null
                                      : Number(e.target.value),
                                });
                            }}
                          />
                        </label>
                        <label>
                          RPE
                          <DecimalInput
                            aria-label={`Serie ${n + 1}, RPE`}
                            max={10}
                            disabled={readonly}
                            value={set.rpe}
                            placeholder="—"
                            onValueChange={(rpe) =>
                              setUpdate(set.id, {
                                rpe: rpe !== null && rpe < 1 ? null : rpe,
                              })
                            }
                          />
                        </label>
                      </div>
                    </details>
                  </div>
                ))}
              </div>
            )}
            {!readonly && (
              <div className="actions wrap">
                <Button
                  variant="ghost"
                  onClick={() =>
                    itemUpdate({
                      ...item,
                      sets: [
                        ...item.sets,
                        {
                          id: uid(),
                          value: null,
                          weight: null,
                          rir: null,
                          rpe: null,
                          done: false,
                        },
                      ],
                    })
                  }
                >
                  <Plus size={16} />
                  Serie
                </Button>
                {!item.sets.some((s) => s.done) && !item.skipped && (
                  <Button
                    variant="ghost"
                    onClick={() => itemUpdate({ ...item, skipped: true })}
                  >
                    Omitir ejercicio
                  </Button>
                )}
              </div>
            )}
            <div className="exercise-extra">
              {readonly ? (
                <p className="progression-summary">
                  <strong>Variante:</strong>{" "}
                  {item.progression || "Sin variante registrada"}
                </p>
              ) : (
                <ProgressionField
                  value={item.progression ?? ""}
                  suggestions={history
                    .flatMap((s) => s.items)
                    .filter((i) => i.exercise.id === item.exercise.id)
                    .map((i) => i.progression ?? "")}
                  onChange={(progression) =>
                    itemUpdate({ ...item, progression })
                  }
                />
              )}
              {(item.exercise.notes || item.notes) && (
                <details className="technique">
                  <summary>Técnica y notas</summary>
                  <p>
                    {item.exercise.notes}
                    {item.exercise.notes && item.notes ? " " : ""}
                    {item.notes}
                  </p>
                </details>
              )}
            </div>
          </section>
          {!readonly && (
            <>
              <div className="rest-options">
                <label>
                  <input
                    type="checkbox"
                    checked={autoRest}
                    onChange={(e) => setAutoRest(e.target.checked)}
                  />{" "}
                  Descanso automático
                </label>
                <label>
                  Descanso (segundos)
                  <input
                    type="number"
                    min="0"
                    max="1800"
                    step="1"
                    value={item.rest}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      if (Number.isInteger(n) && n >= 0 && n <= 1800)
                        itemUpdate({ ...item, rest: n });
                    }}
                  />
                </label>
              </div>
              <div className="rest">
                <Timer size={20} />
                <span>
                  Descanso
                  <br />
                  <small>
                    {timerEnd
                      ? "En curso"
                      : item.rest
                        ? "Sugerido en tu rutina"
                        : "Sin pausa pautada"}
                  </small>
                </span>
                <strong aria-live="off">
                  {Math.floor(
                    (timerDone ? 0 : timerEnd ? remaining : item.rest) / 60,
                  )}
                  :
                  {String(
                    (timerDone ? 0 : timerEnd ? remaining : item.rest) % 60,
                  ).padStart(2, "0")}
                </strong>
                <Button
                  variant="ghost"
                  disabled={!item.rest && !timerEnd}
                  onClick={() => {
                    setTimerDone(false);
                    setTimerEnd(
                      timerEnd ? null : Date.now() + item.rest * 1000,
                    );
                  }}
                >
                  {timerEnd ? "Detener" : "Iniciar"}
                </Button>
              </div>
            </>
          )}
          <div className="actions">
            <Button
              variant="secondary"
              disabled={index === 0}
              onClick={() => setIndex(index - 1)}
              aria-label="Ejercicio anterior"
            >
              <ArrowLeft size={18} />
            </Button>
            <Button
              className="grow"
              onClick={() =>
                index < session.items.length - 1
                  ? setIndex(index + 1)
                  : readonly
                    ? onBack()
                    : setConfirm(true)
              }
            >
              {index < session.items.length - 1
                ? "Siguiente ejercicio"
                : readonly
                  ? "Volver"
                  : "Finalizar sesión"}
              <ArrowRight size={18} />
            </Button>
          </div>
        </>
      ) : (
        <div className="empty">
          <h2>Cargá tu primer ejercicio</h2>
          <p>
            Buscá por nombre y anotá la variante, las reps o el tiempo que
            hiciste.
          </p>
        </div>
      )}
      {!readonly && (
        <Button variant="ghost" className="full" onClick={() => setAdd(true)}>
          <Plus size={17} />
          Agregar ejercicio
        </Button>
      )}
      <details className="session-notes">
        <summary>Notas de la sesión</summary>
        <textarea
          disabled={readonly}
          value={session.notes}
          onChange={(e) =>
            update({ ...current.current, notes: e.target.value })
          }
        />
      </details>
      {!readonly && (
        <Button
          variant="ghost"
          className="full"
          disabled={saving}
          onClick={() => setConfirm(true)}
        >
          Terminar por hoy
        </Button>
      )}
      {add && (
        <Modal
          title="Agregar ejercicio"
          description="Escribí y tocá una sugerencia para agregarla a esta sesión."
          onClose={() => setAdd(false)}
        >
          <SearchPicker
            label="Buscar ejercicio"
            options={exercises.map((e) => ({ ...e, detail: e.group }))}
            resetAfterSelect
            onSelect={(id) => {
              const exercise = exercises.find((e) => e.id === id);
              if (exercise) addExercise(exercise);
            }}
            onCreate={setNewExercise}
          />
        </Modal>
      )}
      {newExercise !== null && (
        <ExerciseEditor
          initialName={newExercise}
          onClose={() => setNewExercise(null)}
          onSave={async (exercise) => {
            await onSaveExercise(exercise);
            addExercise(exercise);
          }}
        />
      )}
      {confirm && (
        <Modal
          title="¿Terminaste por hoy?"
          description={`${done} series completadas. Las series pendientes quedarán sin completar en el historial.`}
          onClose={() => setConfirm(false)}
        >
          <div className="form-grid">
            <Button disabled={saving} onClick={finish}>
              Finalizar y guardar
            </Button>
            <Button variant="secondary" onClick={() => setConfirm(false)}>
              <X size={16} />
              Seguir entrenando
            </Button>
          </div>
        </Modal>
      )}
    </div>
  );
}
