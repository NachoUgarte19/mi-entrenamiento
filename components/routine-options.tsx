import type { Routine } from "@/lib/model";

// Current routines first; archived ones grouped under "Rutinas anteriores".
export function RoutineOptions({ routines }: { routines: Routine[] }) {
  const current = routines.filter((r) => !r.archived),
    previous = routines.filter((r) => r.archived);
  return (
    <>
      {current.map((r) => (
        <option key={r.id} value={r.id}>
          {r.name}
        </option>
      ))}
      {previous.length > 0 && (
        <optgroup label="Rutinas anteriores">
          {previous.map((r) => (
            <option key={r.id} value={r.id}>
              {r.name}
            </option>
          ))}
        </optgroup>
      )}
    </>
  );
}
