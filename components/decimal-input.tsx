"use client";
import { useEffect, useState, type InputHTMLAttributes } from "react";
import { parseDecimal } from "@/lib/decimal";

type Props = Omit<
  InputHTMLAttributes<HTMLInputElement>,
  "value" | "onChange" | "type" | "min" | "max"
> & {
  value: number | null;
  onValueChange: (value: number | null) => void;
  min?: number;
  max?: number;
  integer?: boolean;
};

const show = (n: number | null) =>
  n === null ? "" : String(n).replace(".", ",");

// Text input that accepts "12,5" and "12.5". type="number" rejects the comma
// on iPhones set to Spanish, which left the field empty.
export function DecimalInput({
  value,
  onValueChange,
  min = 0,
  max = Infinity,
  integer = false,
  onBlur,
  ...rest
}: Props) {
  const [text, setText] = useState(show(value));
  useEffect(() => {
    setText((current) =>
      parseDecimal(current) === value ? current : show(value),
    );
  }, [value]);
  return (
    <input
      {...rest}
      type="text"
      inputMode={integer ? "numeric" : "decimal"}
      autoComplete="off"
      value={text}
      onChange={(e) => {
        const next = e.target.value;
        if (!/^\d*([.,]\d*)?$/.test(next.trim())) return;
        if (integer && /[.,]/.test(next)) return;
        const parsed = parseDecimal(next);
        if (parsed !== null && (parsed < min || parsed > max)) return;
        setText(next);
        if (parsed !== value) onValueChange(parsed);
      }}
      onBlur={(e) => {
        setText(show(value));
        onBlur?.(e);
      }}
    />
  );
}
