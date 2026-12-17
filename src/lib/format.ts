import type { GradingMode, Weekday } from "@/core/types";

export const GRADING_MODE_LABELS: Record<GradingMode, string> = {
  guided_arithmetic: "Modo Guiado — Média Aritmética",
  guided_weighted: "Modo Guiado — Média Ponderada",
  formula: "Modo Fórmula Livre (Parser Seguro)",
};

export function plural(
  count: number,
  singular: string,
  pluralWord: string,
): string {
  return `${count} ${count === 1 ? singular : pluralWord}`;
}

export const WEEKDAY_SHORT: Record<Weekday, string> = {
  0: "Dom",
  1: "Seg",
  2: "Ter",
  3: "Qua",
  4: "Qui",
  5: "Sex",
  6: "Sáb",
};

export const WEEKDAY_FULL: Record<Weekday, string> = {
  0: "Domingo",
  1: "Segunda-feira",
  2: "Terça-feira",
  3: "Quarta-feira",
  4: "Quinta-feira",
  5: "Sexta-feira",
  6: "Sábado",
};

export const ACADEMIC_WEEKDAYS: Weekday[] = [1, 2, 3, 4, 5, 6];

export function formatDecimal(value: number): string {
  return value.toLocaleString("pt-BR", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
}

export function formatPercent(value: number): string {
  return `${value.toLocaleString("pt-BR", {
    minimumFractionDigits: 1,
    maximumFractionDigits: 1,
  })}%`;
}

export function formatIsoDateBr(iso?: string): string {
  if (!iso) return "—";
  const parts = iso.split("-");
  if (parts.length !== 3) return iso;
  return `${parts[2]}/${parts[1]}/${parts[0]}`;
}

export function todayIsoLocal(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, "0");
  const d = String(now.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}

export function createId(prefix: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `${prefix}-${crypto.randomUUID()}`;
  }
  return `${prefix}-${Date.now()}-${Math.random().toString(36).slice(2, 9)}`;
}
