"use client";

import {
  CheckCircle2Icon,
  InfoIcon,
  TargetIcon,
  XCircleIcon,
} from "lucide-react";
import { simulateGoal } from "@/core/simulator";
import type { GradeVariable, Subject } from "@/core/types";
import { formatDecimal } from "@/lib/format";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface SimulatorCardProps {
  subject: Subject;
  variables: GradeVariable[];
}

export function SimulatorCard({ subject, variables }: SimulatorCardProps) {
  const sim = simulateGoal(subject, variables);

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

  return (
    <Card className="rounded-2xl">
      <CardContent className="flex items-center gap-3 py-4 text-sm text-muted-foreground">
        <InfoIcon className="size-4 shrink-0 text-primary" aria-hidden="true" />
        {data.status === "sem_pendentes" ? (
          <span>
            Todas as avaliações desta disciplina já foram lançadas. Deixe uma
            avaliação como <strong>pendente</strong> para simular a nota
            necessária.
          </span>
        ) : (
          <span>
            Há <strong>{data.pendingVariables.length}</strong> avaliações
            pendentes ({data.pendingVariables.join(", ")}). O Simulador de Meta
            é ativado automaticamente quando restar exatamente <strong>1</strong>{" "}
            avaliação pendente.
          </span>
        )}
      </CardContent>
    </Card>
  );
}
