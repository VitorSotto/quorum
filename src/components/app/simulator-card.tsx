"use client";

import * as React from "react";
import {
  CheckCircle2Icon,
  InfoIcon,
  SlidersHorizontalIcon,
  TargetIcon,
  XCircleIcon,
} from "lucide-react";
import {
  simulateGoal,
  simulateGoalWithHypotheticals,
  simulateMultiGoalUniform,
} from "@/core/simulator";
import type { GradeVariable, Subject } from "@/core/types";
import { formatDecimal } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface SimulatorCardProps {
  subject: Subject;
  variables: GradeVariable[];
}

export function SimulatorCard({ subject, variables }: SimulatorCardProps) {
  const sim = simulateGoal(subject, variables);

  const pendingNames =
    sim.ok && sim.value.status === "multiplas_pendentes"
      ? sim.value.pendingVariables
      : [];
  const pendingKey = pendingNames.join("|");

  const [targetName, setTargetName] = React.useState<string>(
    pendingNames[pendingNames.length - 1] ?? "",
  );
  const [hypDrafts, setHypDrafts] = React.useState<Record<string, string>>({});

  React.useEffect(() => {
    if (pendingNames.length === 0) return;
    setTargetName((prev) =>
      pendingNames.includes(prev) ? prev : pendingNames[pendingNames.length - 1],
    );
    setHypDrafts((prev) => {
      const next: Record<string, string> = {};
      for (const name of pendingNames) {
        const v = variables.find((item) => item.name === name);
        const defaultVal = v
          ? String(Math.min(subject.passingGrade, v.maxGrade))
          : "0";
        next[name] = prev[name] ?? defaultVal;
      }
      return next;
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [subject.id, pendingKey]);

  if (!sim.ok) {
    return (
      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <TargetIcon className="size-4 text-primary" aria-hidden="true" />
            Simulador de Meta
          </CardTitle>
          <CardDescription>{sim.error.message}</CardDescription>
        </CardHeader>
      </Card>
    );
  }

  const data = sim.value;

  if (data.status === "alcancavel") {
    return (
      <Card className="rounded-2xl border-highlight-border bg-highlight-surface text-highlight-foreground">
        <CardHeader className="pb-2">
          <CardDescription className="flex items-center gap-1.5 text-highlight-muted">
            <TargetIcon className="size-4" aria-hidden="true" />
            Simulador de Meta · 1 avaliação pendente
          </CardDescription>
          <CardTitle className="flex flex-wrap items-baseline justify-between gap-3">
            <span className="text-base font-medium">
              Nota mínima em{" "}
              <strong className="font-mono text-highlight-accent">
                {data.variableName}
              </strong>{" "}
              ({data.variableLabel}) para média {formatDecimal(subject.passingGrade)}:
            </span>
            <span className="font-mono text-3xl font-bold text-highlight-accent tabular-nums">
              {formatDecimal(data.requiredScore)}
              <span className="ml-1 text-sm font-normal text-highlight-muted">
                / {formatDecimal(data.maxGrade)}
              </span>
            </span>
          </CardTitle>
        </CardHeader>
      </Card>
    );
  }

  if (data.status === "ja_aprovado") {
    return (
      <Card className="rounded-2xl border-status-safe-border bg-status-safe-surface text-status-safe">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <CheckCircle2Icon className="size-4" aria-hidden="true" />
            Você já atingiu a média mínima ({formatDecimal(subject.passingGrade)})
          </CardTitle>
          <CardDescription className="text-status-safe/90">
            Mesmo tirando <strong className="font-mono">0,00</strong> em{" "}
            <strong className="font-mono">{data.variableName}</strong>, sua nota
            já fica em{" "}
            <strong className="font-mono tabular-nums">
              {formatDecimal(data.scoreAtZero)}
            </strong>
            .
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (data.status === "impossivel") {
    return (
      <Card className="rounded-2xl border-status-danger-border bg-status-danger-surface text-status-danger">
        <CardHeader className="pb-2">
          <CardTitle className="flex items-center gap-2 text-base">
            <XCircleIcon className="size-4" aria-hidden="true" />
            Meta matematicamente impossível com {data.variableName}
          </CardTitle>
          <CardDescription className="text-status-danger/90">
            Mesmo tirando a nota máxima ({formatDecimal(data.maxGrade)}) em{" "}
            <strong className="font-mono">{data.variableName}</strong>, a nota
            máxima atingível é{" "}
            <strong className="font-mono tabular-nums">
              {formatDecimal(data.maxAchievableScore)}
            </strong>{" "}
            (mínimo exigido: {formatDecimal(subject.passingGrade)}).
          </CardDescription>
        </CardHeader>
      </Card>
    );
  }

  if (data.status === "sem_pendentes") {
    return (
      <Card className="rounded-2xl">
        <CardContent className="flex items-center gap-3 py-4 text-sm text-muted-foreground">
          <InfoIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
          <span>
            Todas as avaliações desta disciplina já foram lançadas. Deixe uma ou
            mais avaliações como <strong>pendente</strong> para simular a nota
            necessária.
          </span>
        </CardContent>
      </Card>
    );
  }

  // Multiplas pendentes: meta uniforme + simulacao hipotetica interativa
  const uniform = simulateMultiGoalUniform(subject, variables);
  const activeTarget = pendingNames.includes(targetName)
    ? targetName
    : pendingNames[pendingNames.length - 1];

  const hypNumbers: Record<string, number> = {};
  for (const name of pendingNames) {
    if (name === activeTarget) continue;
    const raw = (hypDrafts[name] ?? "0").trim().replace(",", ".");
    hypNumbers[name] = raw === "" ? 0 : Number(raw);
  }
  const hypSim = simulateGoalWithHypotheticals(
    subject,
    variables,
    activeTarget,
    hypNumbers,
  );

  return (
    <Card className="rounded-2xl">
      <CardHeader className="pb-3">
        <CardDescription className="flex items-center gap-1.5">
          <SlidersHorizontalIcon className="size-3.5 text-primary" aria-hidden="true" />
          Simulador de Meta · {pendingNames.length} avaliações pendentes
        </CardDescription>
        <CardTitle className="flex flex-wrap items-center justify-between gap-2 text-base">
          <span>
            {uniform.ok && uniform.value.status === "alcancavel" ? (
              <>
                Meta uniforme: tire ao menos{" "}
                <strong className="font-mono text-primary tabular-nums">
                  {formatDecimal(uniform.value.requiredScore)}
                </strong>{" "}
                em cada pendente ({pendingNames.join(", ")})
              </>
            ) : uniform.ok && uniform.value.status === "ja_aprovado" ? (
              <span className="text-status-safe">
                Você já garantiu a média ({formatDecimal(uniform.value.scoreAtZero)})
              </span>
            ) : uniform.ok && uniform.value.status === "impossivel" ? (
              <span className="text-status-danger">
                Impossível atingir {formatDecimal(subject.passingGrade)} (teto{" "}
                {formatDecimal(uniform.value.maxAchievableScore)})
              </span>
            ) : (
              "Simulação com múltiplas avaliações pendentes"
            )}
          </span>
          <Badge variant="outline" className="font-mono text-[11px]">
            Cenário hipotético
          </Badge>
        </CardTitle>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
          <span>Calcular nota mínima em:</span>
          {pendingNames.map((name) => (
            <Button
              key={name}
              type="button"
              size="xs"
              variant={activeTarget === name ? "default" : "outline"}
              onClick={() => setTargetName(name)}
              className="cursor-pointer font-mono"
            >
              {name}
            </Button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3">
          {pendingNames
            .filter((name) => name !== activeTarget)
            .map((name) => {
              const v = variables.find((item) => item.name === name);
              const max = v?.maxGrade ?? 10;
              return (
                <label
                  key={name}
                  className="flex items-center justify-between gap-2 rounded-xl border bg-muted/20 px-3 py-2 text-xs"
                >
                  <span className="min-w-0 truncate">
                    Se <strong className="font-mono">{name}</strong> =
                  </span>
                  <div className="flex items-center gap-1">
                    <Input
                      type="text"
                      inputMode="decimal"
                      value={hypDrafts[name] ?? ""}
                      onChange={(e) =>
                        setHypDrafts((prev) => ({
                          ...prev,
                          [name]: e.target.value,
                        }))
                      }
                      aria-label={`Nota hipotética para ${name}`}
                      className="h-7 w-16 font-mono text-xs"
                    />
                    <span className="font-mono text-[11px] text-muted-foreground">
                      /{formatDecimal(max)}
                    </span>
                  </div>
                </label>
              );
            })}
        </div>

        <div className="rounded-xl border border-primary/20 bg-accent/40 px-3.5 py-2.5 text-sm">
          {!hypSim.ok ? (
            <span className="text-status-danger">{hypSim.error.message}</span>
          ) : hypSim.value.status === "alcancavel" ? (
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <span>
                Precisa tirar em{" "}
                <strong className="font-mono">{hypSim.value.variableName}</strong>:
              </span>
              <span className="font-mono text-xl font-bold text-primary tabular-nums">
                {formatDecimal(hypSim.value.requiredScore)}{" "}
                <span className="text-xs font-normal text-muted-foreground">
                  / {formatDecimal(hypSim.value.maxGrade)}
                </span>
              </span>
            </div>
          ) : hypSim.value.status === "ja_aprovado" ? (
            <span className="font-medium text-status-safe">
              Com essas notas hipotéticas, você já passa (nota com{" "}
              <span className="font-mono">{hypSim.value.variableName} = 0</span>:{" "}
              <strong className="font-mono tabular-nums">
                {formatDecimal(hypSim.value.scoreAtZero)}
              </strong>
              ).
            </span>
          ) : hypSim.value.status === "impossivel" ? (
            <span className="font-medium text-status-danger">
              Mesmo tirando {formatDecimal(hypSim.value.maxGrade)} em{" "}
              <span className="font-mono">{hypSim.value.variableName}</span>, o
              máximo seria{" "}
              <strong className="font-mono tabular-nums">
                {formatDecimal(hypSim.value.maxAchievableScore)}
              </strong>
              .
            </span>
          ) : null}
        </div>
      </CardContent>
    </Card>
  );
}
