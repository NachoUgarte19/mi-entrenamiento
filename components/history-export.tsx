"use client";
import { useMemo, useState } from "react";
import { Download } from "lucide-react";
import { type TrainingSession, type Cardio, localDate } from "@/lib/model";
import { historyReport, historyCsv } from "@/lib/history-export";
import { Button } from "./ui/button";
import { Modal } from "./ui/modal";

function download(content: string, type: string, filename: string) {
  const url = URL.createObjectURL(new Blob([content], { type }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 10000);
}
export function HistoryExport({
  sessions,
  cardio,
  onClose,
}: {
  sessions: TrainingSession[];
  cardio: Cardio[];
  onClose: () => void;
}) {
  const [from, setFrom] = useState(""),
    [to, setTo] = useState(""),
    [includeActive, setIncludeActive] = useState(false),
    [downloadError, setDownloadError] = useState("");
  const result = useMemo(() => {
    try {
      return {
        report: historyReport(sessions, cardio, { from, to, includeActive }),
        error: "",
      };
    } catch (error) {
      return {
        report: null,
        error:
          error instanceof Error
            ? error.message
            : "No pudimos preparar el historial.",
      };
    }
  }, [sessions, cardio, from, to, includeActive]);
  const report = result.report;
  const empty = !report || (!report.sessions.length && !report.cardio.length);
  const file = "historial-" + (from || "inicio") + "-" + (to || localDate());
  function save(format: "json" | "csv") {
    if (!report || empty) return;
    try {
      setDownloadError("");
      download(
        format === "json"
          ? JSON.stringify(report, null, 2)
          : historyCsv(report),
        format === "json"
          ? "application/json;charset=utf-8"
          : "text/csv;charset=utf-8",
        file + "." + format,
      );
    } catch {
      setDownloadError("No pudimos descargar el archivo. Intentá nuevamente.");
    }
  }
  return (
    <Modal
      title="Exportar historial"
      description="Descargá tu entrenamiento para analizarlo o compartirlo en un chat."
      onClose={onClose}
    >
      <div className="form-grid">
        <div className="two-fields">
          <label>
            Desde
            <input
              type="date"
              value={from}
              onChange={(e) => setFrom(e.target.value)}
            />
          </label>
          <label>
            Hasta
            <input
              type="date"
              value={to}
              onChange={(e) => setTo(e.target.value)}
            />
          </label>
        </div>
        <p className="muted text-small">
          Dejá las fechas vacías para descargar todo tu historial. El reporte
          incluye entrenamientos y cardio.
        </p>
        <label className="check-label">
          <input
            type="checkbox"
            checked={includeActive}
            onChange={(e) => setIncludeActive(e.target.checked)}
          />
          Incluir sesiones en curso
        </label>
        {(result.error || downloadError) && (
          <p className="error" role="alert">
            {result.error || downloadError}
          </p>
        )}
        {report && (
          <div className="notice" aria-live="polite">
            <strong>
              {report.summary.completedSessions}{" "}
              {report.summary.completedSessions === 1
                ? "entrenamiento finalizado"
                : "entrenamientos finalizados"}{" "}
              · {report.summary.completedSets}{" "}
              {report.summary.completedSets === 1
                ? "serie realizada"
                : "series realizadas"}
            </strong>
            <p>
              {report.summary.cardioActivities}{" "}
              {report.summary.cardioActivities === 1
                ? "actividad de cardio"
                : "actividades de cardio"}{" "}
              · {report.summary.activeDays}{" "}
              {report.summary.activeDays === 1
                ? "día con actividad"
                : "días con actividad"}
              {includeActive
                ? " · " +
                  report.summary.activeSessions +
                  (report.summary.activeSessions === 1
                    ? " sesión en curso"
                    : " sesiones en curso")
                : ""}
            </p>
          </div>
        )}
        {empty && !result.error && (
          <p>No hay registros para las fechas elegidas.</p>
        )}
        <Button disabled={empty} onClick={() => save("json")}>
          <Download size={17} />
          Descargar JSON para analizar
        </Button>
        <p className="muted text-small">
          Recomendado para compartir en un chat: conserva variantes, cada serie,
          unidades, esfuerzo, notas y cardio.
        </p>
        <Button
          variant="secondary"
          disabled={empty}
          onClick={() => save("csv")}
        >
          <Download size={17} />
          Descargar CSV
        </Button>
        <p className="muted text-small">
          Tabla para abrir en una planilla. Cada serie ocupa una fila y cada
          actividad de cardio otra. El respaldo completo sigue disponible en
          Cuenta y respaldo.
        </p>
      </div>
    </Modal>
  );
}
