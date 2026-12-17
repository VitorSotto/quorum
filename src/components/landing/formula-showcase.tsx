"use client";

import * as React from "react";
import { CheckCircle2Icon, ShieldCheckIcon, XCircleIcon } from "lucide-react";
import { evaluateFormula } from "@/core/formula";
import { formatDecimal } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

const INITIAL_VARS: Record<string, string> = {
  P1: "5",
  SUB: "8",
  P2: "7",
  L1: "9",
  L2: "7",
};

export function FormulaShowcase() {
  const [expr, setExpr] = React.useState(
    "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)",
  );
  const [draftVars, setDraftVars] =
    React.useState<Record<string, string>>(INITIAL_VARS);

  const numericVars = React.useMemo(() => {
    const map: Record<string, number> = {};
    for (const [key, raw] of Object.entries(draftVars)) {
      const parsed = Number(raw.replace(",", "."));
      map[key] = Number.isFinite(parsed) ? parsed : 0;
    }
    return map;
  }, [draftVars]);

  const result = React.useMemo(
    () => evaluateFormula(expr, numericVars),
    [expr, numericVars],
  );

  return (
    <Card className="rounded-2xl shadow-sm">
      <CardHeader className="pb-3">
        <CardTitle className="text-base">
          Experimente o motor de fórmulas ao vivo
        </CardTitle>
        <CardDescription className="text-xs">
          Avaliado localmente pelo parser Recursive Descent (zero eval)
        </CardDescription>
        <CardAction>
          <Badge variant="secondary" className="gap-1 font-mono text-[11px]">
            <ShieldCheckIcon className="size-3 text-primary" aria-hidden="true" />
            Parser Seguro
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <Input
          value={expr}
          onChange={(e) => setExpr(e.target.value)}
          className="font-mono text-xs sm:text-sm"
          aria-label="Fórmula de demonstração"
          aria-invalid={!result.ok}
        />

        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {Object.entries(draftVars).map(([key, val]) => (
            <label
              key={key}
              className="flex flex-col gap-1 rounded-xl border bg-muted/30 p-2"
            >
              <span className="font-mono text-[11px] font-semibold text-muted-foreground">
                {key}
              </span>
              <input
                type="text"
                inputMode="decimal"
                value={val}
                onChange={(e) =>
                  setDraftVars((prev) => ({
                    ...prev,
                    [key]: e.target.value,
                  }))
                }
                className="w-full bg-transparent font-mono text-sm font-semibold tabular-nums outline-none"
              />
            </label>
          ))}
        </div>

        {result.ok ? (
          <div className="flex items-center justify-between rounded-xl border border-status-safe-border bg-status-safe-surface px-4 py-3 text-status-safe">
            <span className="flex items-center gap-2 text-xs font-semibold uppercase tracking-wide">
              <CheckCircle2Icon className="size-4" aria-hidden="true" />
              Média calculada
            </span>
            <span className="font-mono text-2xl font-bold tabular-nums">
              {formatDecimal(result.value)}
            </span>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-status-danger-border bg-status-danger-surface px-4 py-3 text-xs text-status-danger">
            <XCircleIcon className="size-4 shrink-0" aria-hidden="true" />
            <span>{result.error.message}</span>
          </div>
        )}
      </CardContent>
    </Card>
  );
}
