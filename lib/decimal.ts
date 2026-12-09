// Parses numbers typed with a comma or a dot as decimal separator ("12,5", "12.5").
export function parseDecimal(raw: string): number | null {
  const text = raw.trim().replace(",", ".");
  if (!text || text === ".") return null;
  if (!/^\d*\.?\d*$/.test(text)) return null;
  const n = Number(text);
  return Number.isFinite(n) ? n : null;
}

export function formatDecimal(n: number) {
  return n.toLocaleString("es-AR", { maximumFractionDigits: 2 });
}
