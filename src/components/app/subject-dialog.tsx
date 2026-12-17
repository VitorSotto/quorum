"use client";

import * as React from "react";
import { BookOpenIcon, CalendarCheck2Icon, SlidersHorizontalIcon } from "lucide-react";
import { toast } from "sonner";
import { computeCalendarWorkload } from "@/core/calendar";
import type {
  ClassMeeting,
  GradingMode,
  Semester,
  Subject,
  Weekday,
  WorkloadMode,
} from "@/core/types";
import { useQuorum } from "@/hooks/use-quorum";
import {
  ACADEMIC_WEEKDAYS,
  GRADING_MODE_LABELS,
  WEEKDAY_SHORT,
  createId,
  plural,
} from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldDescription, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";

interface SubjectDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semester: Semester;
  subject?: Subject | null;
}

export function SubjectDialog({
  open,
  onOpenChange,
  semester,
  subject,
}: SubjectDialogProps) {
  const { saveSubject } = useQuorum();
  const isEditing = Boolean(subject);
  const semesterHasDates = Boolean(semester.startDate && semester.endDate);

  const [name, setName] = React.useState("");
  const [code, setCode] = React.useState("");
  const [workloadMode, setWorkloadMode] = React.useState<WorkloadMode>(
    semesterHasDates ? "calendar" : "manual",
  );
  const [totalHours, setTotalHours] = React.useState("60");
  const [hoursPerClass, setHoursPerClass] = React.useState("2");
  const [minAttendancePct, setMinAttendancePct] = React.useState("75");
  const [passingGrade, setPassingGrade] = React.useState("6");
  const [gradingMode, setGradingMode] =
    React.useState<GradingMode>("guided_weighted");
  const [formula, setFormula] = React.useState("");
  const [scheduleMap, setScheduleMap] = React.useState<Record<number, number>>(
    {},
  );
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (subject) {
      setName(subject.name);
      setCode(subject.code ?? "");
      setWorkloadMode(subject.workloadMode);
      setTotalHours(String(subject.totalHours));
      setHoursPerClass(String(subject.hoursPerClass));
      setMinAttendancePct(String(subject.minAttendancePct));
      setPassingGrade(String(subject.passingGrade));
      setGradingMode(subject.gradingMode);
      setFormula(subject.formula ?? "");
      const nextMap: Record<number, number> = {};
      for (const m of subject.schedule) nextMap[m.weekday] = m.classesCount;
      setScheduleMap(nextMap);
    } else {
      setName("");
      setCode("");
      setWorkloadMode(semesterHasDates ? "calendar" : "manual");
      setTotalHours("60");
      setHoursPerClass("2");
      setMinAttendancePct("75");
      setPassingGrade("6");
      setGradingMode("guided_weighted");
      setFormula("");
      setScheduleMap(semesterHasDates ? { 1: 1, 3: 1 } : {});
    }
    setErrorMsg(null);
  }, [open, subject, semesterHasDates]);

  const scheduleList: ClassMeeting[] = React.useMemo(
    () =>
      Object.entries(scheduleMap)
        .filter(([, count]) => count > 0)
        .map(([day, count]) => ({
          weekday: Number(day) as Weekday,
          classesCount: count,
        }))
        .sort((a, b) => a.weekday - b.weekday),
    [scheduleMap],
  );

  const calendarPreview = React.useMemo(() => {
    const hpc = Number(hoursPerClass);
    if (
      !semester.startDate ||
      !semester.endDate ||
      scheduleList.length === 0 ||
      !Number.isFinite(hpc) ||
      hpc <= 0
    ) {
      return null;
    }
    return computeCalendarWorkload(
      semester.startDate,
      semester.endDate,
      scheduleList,
      semester.holidays,
      hpc,
    );
  }, [semester, scheduleList, hoursPerClass]);

  const toggleDay = (day: Weekday) => {
    setScheduleMap((prev) => {
      const next = { ...prev };
      if (next[day]) {
        delete next[day];
      } else {
        next[day] = 1;
      }
      return next;
    });
  };

  const setDayCount = (day: Weekday, count: number) => {
    setScheduleMap((prev) => ({
      ...prev,
      [day]: Math.max(1, Math.min(8, count)),
    }));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const hpc = Number(hoursPerClass);
    const computedTotalHours =
      workloadMode === "calendar"
        ? (calendarPreview?.totalHours ?? subject?.totalHours ?? 60)
        : Number(totalHours);

    const now = new Date().toISOString();
    const payload: Subject = {
      id: subject?.id ?? createId("sub"),
      semesterId: semester.id,
      name: name.trim(),
      code: code.trim() || undefined,
      workloadMode,
      totalHours: computedTotalHours,
      hoursPerClass: hpc,
      schedule: scheduleList,
      minAttendancePct: Number(minAttendancePct),
      passingGrade: Number(passingGrade),
      gradingMode,
      formula:
        gradingMode === "formula"
          ? formula.trim() || undefined
          : subject?.formula,
      createdAt: subject?.createdAt ?? now,
      updatedAt: now,
    };

    setSubmitting(true);
    try {
      const res = await saveSubject(payload);
      if (!res.ok) {
        setErrorMsg(res.error.message);
        return;
      }
      toast.success(
        isEditing
          ? `Disciplina "${payload.name}" atualizada.`
          : `Disciplina "${payload.name}" adicionada.`,
      );
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[90vh] flex-col gap-0 overflow-hidden p-0 sm:max-w-xl">
        <form
          onSubmit={handleSubmit}
          className="flex min-h-0 flex-1 flex-col overflow-hidden"
        >
          <DialogHeader className="shrink-0 border-b px-5 pt-5 pb-3 pr-10">
            <DialogTitle className="flex items-center gap-2">
              <BookOpenIcon className="size-4 text-primary" aria-hidden="true" />
              {isEditing ? "Editar disciplina" : "Nova disciplina"}
            </DialogTitle>
            <DialogDescription>
              Defina a carga horária (via calendário do semestre ou manual), a
              grade semanal e o modo de cálculo das notas.
            </DialogDescription>
          </DialogHeader>

          <div className="flex flex-1 flex-col gap-4 overflow-y-auto px-5 py-4">
          {errorMsg ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-[1fr_140px]">
              <Field>
                <FieldLabel htmlFor="sub-name">Nome da disciplina</FieldLabel>
                <Input
                  id="sub-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Aplicações de IA Generativa"
                  required
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="sub-code">Código (opcional)</FieldLabel>
                <Input
                  id="sub-code"
                  value={code}
                  onChange={(e) => setCode(e.target.value)}
                  placeholder="1004767"
                  className="font-mono"
                />
              </Field>
            </div>

            <Field>
              <FieldLabel>Cálculo de carga horária</FieldLabel>
              <div className="grid grid-cols-2 gap-2">
                <Button
                  type="button"
                  variant={workloadMode === "calendar" ? "default" : "outline"}
                  size="sm"
                  disabled={!semesterHasDates}
                  onClick={() => setWorkloadMode("calendar")}
                  className="cursor-pointer justify-start"
                >
                  <CalendarCheck2Icon data-icon="inline-start" aria-hidden="true" />
                  Calendário do semestre
                </Button>
                <Button
                  type="button"
                  variant={workloadMode === "manual" ? "default" : "outline"}
                  size="sm"
                  onClick={() => setWorkloadMode("manual")}
                  className="cursor-pointer justify-start"
                >
                  <SlidersHorizontalIcon data-icon="inline-start" aria-hidden="true" />
                  Carga horária manual
                </Button>
              </div>
              {!semesterHasDates ? (
                <FieldDescription>
                  Defina início e fim no semestre para habilitar o modo calendário.
                </FieldDescription>
              ) : null}
            </Field>

            <div
              className={`grid grid-cols-2 gap-3 ${
                workloadMode === "manual" ? "sm:grid-cols-4" : "sm:grid-cols-3"
              }`}
            >
              {workloadMode === "manual" ? (
                <Field>
                  <FieldLabel htmlFor="sub-hours">Carga total (h)</FieldLabel>
                  <Input
                    id="sub-hours"
                    type="number"
                    min="1"
                    step="1"
                    value={totalHours}
                    onChange={(e) => setTotalHours(e.target.value)}
                    className="font-mono"
                    required
                  />
                </Field>
              ) : null}

              <Field>
                <FieldLabel htmlFor="sub-hpc">Horas / aula</FieldLabel>
                <Input
                  id="sub-hpc"
                  type="number"
                  min="0.5"
                  step="0.5"
                  value={hoursPerClass}
                  onChange={(e) => setHoursPerClass(e.target.value)}
                  className="font-mono"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="sub-min-att">Freq. mín. (%)</FieldLabel>
                <Input
                  id="sub-min-att"
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={minAttendancePct}
                  onChange={(e) => setMinAttendancePct(e.target.value)}
                  className="font-mono"
                  required
                />
              </Field>

              <Field>
                <FieldLabel htmlFor="sub-pass">Média mín.</FieldLabel>
                <Input
                  id="sub-pass"
                  type="number"
                  min="0"
                  step="0.1"
                  value={passingGrade}
                  onChange={(e) => setPassingGrade(e.target.value)}
                  className="font-mono"
                  required
                />
              </Field>
            </div>

            <Field>
              <FieldLabel>
                Grade semanal (dias com aula e nº de aulas no dia)
              </FieldLabel>
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
                {ACADEMIC_WEEKDAYS.map((day) => {
                  const active = Boolean(scheduleMap[day]);
                  const count = scheduleMap[day] ?? 1;
                  return (
                    <div
                      key={day}
                      className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 transition-colors ${
                        active
                          ? "border-primary bg-accent/60"
                          : "border-border bg-muted/20"
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleDay(day)}
                        className="flex flex-1 cursor-pointer items-center gap-1.5 text-left text-xs font-semibold"
                        aria-pressed={active}
                      >
                        <span
                          className={`size-2 rounded-full ${
                            active ? "bg-primary" : "bg-muted-foreground/40"
                          }`}
                        />
                        {WEEKDAY_SHORT[day]}
                      </button>
                      {active ? (
                        <div className="flex items-center gap-1">
                          <button
                            type="button"
                            onClick={() => setDayCount(day, count - 1)}
                            className="flex size-5 cursor-pointer items-center justify-center rounded border bg-background font-mono text-xs"
                            aria-label={`Diminuir aulas na ${WEEKDAY_SHORT[day]}`}
                          >
                            -
                          </button>
                          <span className="w-4 text-center font-mono text-xs font-semibold tabular-nums">
                            {count}
                          </span>
                          <button
                            type="button"
                            onClick={() => setDayCount(day, count + 1)}
                            className="flex size-5 cursor-pointer items-center justify-center rounded border bg-background font-mono text-xs"
                            aria-label={`Aumentar aulas na ${WEEKDAY_SHORT[day]}`}
                          >
                            +
                          </button>
                        </div>
                      ) : null}
                    </div>
                  );
                })}
              </div>

              {workloadMode === "calendar" && calendarPreview ? (
                <div className="flex flex-wrap items-center gap-2 rounded-xl border border-status-safe-border bg-status-safe-surface px-3 py-2 text-xs text-status-safe">
                  <span className="font-semibold">
                    Total calculado: {plural(calendarPreview.totalClasses, "aula", "aulas")} (
                    {calendarPreview.totalHours}h) em{" "}
                    {plural(calendarPreview.scheduledDaysCount, "dia letivo", "dias letivos")}
                  </span>
                  <Badge variant="outline" className="font-mono text-[11px]">
                    {plural(calendarPreview.skippedHolidayDates.length, "feriado descontado", "feriados descontados")}
                  </Badge>
                </div>
              ) : null}
            </Field>

            <Field>
              <FieldLabel>Modo de cálculo de notas</FieldLabel>
              <Select
                value={gradingMode}
                items={GRADING_MODE_LABELS}
                onValueChange={(v) => {
                  if (v) setGradingMode(v as GradingMode);
                }}
              >
                <SelectTrigger className="w-full">
                  <SelectValue>{GRADING_MODE_LABELS[gradingMode]}</SelectValue>
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="guided_arithmetic">
                      {GRADING_MODE_LABELS.guided_arithmetic}
                    </SelectItem>
                    <SelectItem value="guided_weighted">
                      {GRADING_MODE_LABELS.guided_weighted}
                    </SelectItem>
                    <SelectItem value="formula">
                      {GRADING_MODE_LABELS.formula}
                    </SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>

            {gradingMode === "formula" ? (
              <Field>
                <FieldLabel htmlFor="sub-formula">
                  Fórmula inicial (editável no painel da disciplina)
                </FieldLabel>
                <Input
                  id="sub-formula"
                  value={formula}
                  onChange={(e) => setFormula(e.target.value)}
                  placeholder="Ex.: 0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)"
                  className="font-mono text-xs"
                />
              </Field>
            ) : null}
          </FieldGroup>
          </div>

          <DialogFooter className="m-0 shrink-0 rounded-b-xl border-t bg-muted/50 px-5 py-3">
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {isEditing ? "Salvar alterações" : "Adicionar disciplina"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
