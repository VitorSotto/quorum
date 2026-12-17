"use client";

import { CalculatorIcon, ChevronRightIcon } from "lucide-react";
import { calculateAttendance } from "@/core/attendance";
import { calculateGrades } from "@/core/grades";
import { simulateGoal } from "@/core/simulator";
import type { Absence, GradeVariable, Semester, Subject } from "@/core/types";
import { WEEKDAY_SHORT, formatDecimal, formatPercent, plural } from "@/lib/format";
import { cn } from "@/lib/utils";
import {
  AttendanceStatusBadge,
  getStatusBarClass,
} from "@/components/app/status-badge";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface SubjectCardProps {
  subject: Subject;
  semester: Semester;
  absences: Absence[];
  variables: GradeVariable[];
  selected?: boolean;
  onSelect: () => void;
}

export function SubjectCard({
  subject,
  semester,
  absences,
  variables,
  selected = false,
  onSelect,
}: SubjectCardProps) {
  const attendance = calculateAttendance(subject, absences, semester);
  const grades = calculateGrades(subject, variables);
  const sim = simulateGoal(subject, variables);

  const scheduleSummary =
    subject.schedule.length > 0
      ? subject.schedule
          .map((m) => `${WEEKDAY_SHORT[m.weekday]} (${m.classesCount})`)
          .join(" · ")
      : `Manual ${subject.totalHours}h`;

  const subtitle = subject.code
    ? `${subject.code} · ${scheduleSummary}`
    : scheduleSummary;

  return (
    <Card
      onClick={onSelect}
      role="button"
      tabIndex={0}
      onKeyDown={(e) => {
        if (e.key === "Enter" || e.key === " ") {
          e.preventDefault();
          onSelect();
        }
      }}
      className={cn(
        "cursor-pointer rounded-2xl transition-all hover:border-primary/60",
        selected && "border-primary ring-2 ring-primary/20",
      )}
    >
      <CardHeader className="pb-2">
        <CardTitle className="truncate text-base">{subject.name}</CardTitle>
        <CardDescription className="truncate font-mono text-xs">
          {subtitle}
        </CardDescription>
        <CardAction>
          {attendance.ok ? (
            <AttendanceStatusBadge status={attendance.value.status} />
          ) : (
            <Badge variant="destructive">Configurar</Badge>
          )}
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        {attendance.ok ? (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-2 text-xs">
              <span className="text-muted-foreground">
                {plural(attendance.value.totalClassesMissed, "aula perdida", "aulas perdidas")} ·{" "}
                <strong className="font-mono text-foreground tabular-nums">
                  {attendance.value.totalHoursMissed}h / {attendance.value.maxAllowedHours}h máx.
                </strong>
              </span>
              <span className="font-mono font-semibold tabular-nums">
                {formatPercent(attendance.value.attendancePct)}
              </span>
            </div>

            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
              <div
                className={cn(
                  "h-full rounded-full transition-all",
                  getStatusBarClass(attendance.value.status),
                )}
                style={{
                  width: `${Math.min(100, Math.max(0, attendance.value.attendancePct))}%`,
                }}
              />
            </div>

            <span className="text-xs text-muted-foreground">
              {attendance.value.status === "reprovado"
                ? `Limite de ${plural(attendance.value.maxAllowedClasses, "aula", "aulas")} excedido`
                : attendance.value.remainingClasses === 0
                  ? "Sem margem: nenhuma aula inteira restante (próxima falta reprova)"
                  : `Pode faltar mais ${plural(attendance.value.remainingClasses, "aula inteira", "aulas inteiras")}`}
            </span>
          </div>
        ) : (
          <p className="text-xs text-destructive">{attendance.error.message}</p>
        )}

        <div className="flex items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <CalculatorIcon
              className="size-3.5 shrink-0 text-primary"
              aria-hidden="true"
            />
            {grades.ok ? (
              <span className="truncate">
                Nota:{" "}
                <strong className="font-mono text-foreground tabular-nums">
                  {formatDecimal(grades.value.currentScore)}
                </strong>
                {grades.value.pendingCount > 0 ? (
                  <span className="text-muted-foreground">
                    {" "}
                    (máx {formatDecimal(grades.value.maxPotentialScore)})
                  </span>
                ) : null}
              </span>
            ) : (
              <span className="truncate text-muted-foreground">
                {subject.gradingMode === "formula"
                  ? "Definir fórmula / notas"
                  : "Sem avaliações"}
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-1.5">
            {sim.ok && sim.value.status === "alcancavel" ? (
              <Badge variant="secondary" className="font-mono text-[11px] tabular-nums">
                {sim.value.variableName} ≥ {formatDecimal(sim.value.requiredScore)}
              </Badge>
            ) : sim.ok && sim.value.status === "ja_aprovado" ? (
              <Badge variant="outline" className="text-[11px] text-status-safe">
                Aprovado
              </Badge>
            ) : sim.ok && sim.value.status === "impossivel" ? (
              <Badge variant="destructive" className="text-[11px]">
                Impossível
              </Badge>
            ) : null}
            <ChevronRightIcon
              className="size-4 text-muted-foreground"
              aria-hidden="true"
            />
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
