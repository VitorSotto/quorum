"use client";

import * as React from "react";
import { CalendarDaysIcon, SparklesIcon } from "lucide-react";
import { toast } from "sonner";
import { getNationalHolidaysInRange } from "@/core/calendar";
import type { Holiday, Semester } from "@/core/types";
import { useQuorum } from "@/hooks/use-quorum";
import { createId, plural } from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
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
import { Switch } from "@/components/ui/switch";

interface SemesterDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semester?: Semester | null;
}

export function SemesterDialog({
  open,
  onOpenChange,
  semester,
}: SemesterDialogProps) {
  const { saveSemester, activeSemester, subjects } = useQuorum();
  const isEditing = Boolean(semester);
  const calendarSubjectsCount =
    semester && activeSemester?.id === semester.id
      ? subjects.filter((s) => s.workloadMode === "calendar").length
      : 0;

  const [name, setName] = React.useState("");
  const [startDate, setStartDate] = React.useState("");
  const [endDate, setEndDate] = React.useState("");
  const [autoNationalHolidays, setAutoNationalHolidays] = React.useState(true);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);
  const [submitting, setSubmitting] = React.useState(false);

  React.useEffect(() => {
    if (!open) return;
    if (semester) {
      setName(semester.name);
      setStartDate(semester.startDate ?? "");
      setEndDate(semester.endDate ?? "");
      setAutoNationalHolidays(false);
    } else {
      setName("2026/2");
      setStartDate("2026-08-03");
      setEndDate("2026-12-05");
      setAutoNationalHolidays(true);
    }
    setErrorMsg(null);
  }, [open, semester]);

  const previewNationalCount = React.useMemo(() => {
    if (!startDate || !endDate || endDate < startDate) return 0;
    return getNationalHolidaysInRange(startDate, endDate).length;
  }, [startDate, endDate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (calendarSubjectsCount > 0 && (!startDate || !endDate)) {
      setErrorMsg(
        `Este semestre possui ${plural(calendarSubjectsCount, "disciplina", "disciplinas")} em modo calendário. Mantenha início e fim preenchidos ou altere-as para modo manual antes.`,
      );
      return;
    }

    const now = new Date().toISOString();
    let holidays: Holiday[] = semester ? [...semester.holidays] : [];

    if (autoNationalHolidays && startDate && endDate && endDate >= startDate) {
      const nationals = getNationalHolidaysInRange(startDate, endDate);
      const customOnly = holidays.filter((h) => h.source === "custom");
      const map = new Map<string, Holiday>();
      for (const h of nationals) map.set(h.date, h);
      for (const h of customOnly) map.set(h.date, h);
      holidays = Array.from(map.values()).sort((a, b) =>
        a.date.localeCompare(b.date),
      );
    }

    const payload: Semester = {
      id: semester?.id ?? createId("sem"),
      name: name.trim(),
      startDate: startDate || undefined,
      endDate: endDate || undefined,
      holidays,
      isActive: semester?.isActive ?? true,
      createdAt: semester?.createdAt ?? now,
      updatedAt: now,
    };

    setSubmitting(true);
    try {
      const res = await saveSemester(payload);
      if (!res.ok) {
        setErrorMsg(res.error.message);
        return;
      }
      toast.success(
        isEditing
          ? `Semestre "${payload.name}" atualizado.`
          : `Semestre "${payload.name}" criado.`,
      );
      onOpenChange(false);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-md">
        <form onSubmit={handleSubmit} className="flex flex-col gap-4">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-2">
              <CalendarDaysIcon className="size-4 text-primary" aria-hidden="true" />
              {isEditing ? "Editar semestre" : "Novo semestre"}
            </DialogTitle>
            <DialogDescription>
              Configure o período letivo para calcular automaticamente o total de
              aulas de cada disciplina descontando feriados.
            </DialogDescription>
          </DialogHeader>

          {errorMsg ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          ) : null}

          <FieldGroup>
            <Field>
              <FieldLabel htmlFor="sem-name">Nome do semestre</FieldLabel>
              <Input
                id="sem-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Ex.: 2026/2"
                required
              />
            </Field>

            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Field>
                <FieldLabel htmlFor="sem-start">Início das aulas</FieldLabel>
                <DatePicker
                  id="sem-start"
                  value={startDate}
                  onChange={setStartDate}
                  placeholder="Início"
                  clearable
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="sem-end">Fim das aulas</FieldLabel>
                <DatePicker
                  id="sem-end"
                  value={endDate}
                  onChange={setEndDate}
                  placeholder="Fim"
                  clearable
                />
              </Field>
            </div>

            {startDate && endDate && endDate >= startDate ? (
              <div className="flex items-center justify-between gap-3 rounded-xl border bg-muted/40 p-3">
                <div className="flex flex-col gap-0.5">
                  <span className="flex items-center gap-1.5 text-sm font-medium">
                    <SparklesIcon className="size-3.5 text-primary" aria-hidden="true" />
                    Importar feriados nacionais BR
                  </span>
                  <FieldDescription>
                    {plural(previewNationalCount, "feriado detectado", "feriados detectados")} offline neste período
                    (editáveis depois).
                  </FieldDescription>
                </div>
                <Switch
                  checked={autoNationalHolidays}
                  onCheckedChange={setAutoNationalHolidays}
                  aria-label="Importar feriados nacionais brasileiros"
                />
              </div>
            ) : null}
          </FieldGroup>

          <DialogFooter>
            <Button
              type="button"
              variant="outline"
              onClick={() => onOpenChange(false)}
            >
              Cancelar
            </Button>
            <Button type="submit" disabled={submitting}>
              {isEditing ? "Salvar alterações" : "Criar semestre"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
