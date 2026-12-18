"use client";

import * as React from "react";
import { CalendarOffIcon, PlusIcon, SparklesIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { getNationalHolidaysInRange, getWeekday } from "@/core/calendar";
import type { Holiday, Semester } from "@/core/types";
import { useQuorum } from "@/hooks/use-quorum";
import { WEEKDAY_SHORT, formatIsoDateBr, plural } from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DatePicker } from "@/components/ui/date-picker";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { Separator } from "@/components/ui/separator";

interface HolidaysDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  semester: Semester;
}

export function HolidaysDialog({
  open,
  onOpenChange,
  semester,
}: HolidaysDialogProps) {
  const { saveSemester } = useQuorum();
  const [date, setDate] = React.useState("");
  const [name, setName] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const persistHolidays = async (nextHolidays: Holiday[], successText: string) => {
    setErrorMsg(null);
    const sorted = [...nextHolidays].sort((a, b) => a.date.localeCompare(b.date));
    const res = await saveSemester({
      ...semester,
      holidays: sorted,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) {
      setErrorMsg(res.error.message);
      return false;
    }
    toast.success(successText);
    return true;
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!date || !name.trim()) {
      setErrorMsg("Informe a data e o nome do feriado ou recesso.");
      return;
    }
    const ok = await persistHolidays(
      [
        ...semester.holidays,
        { date, name: name.trim(), source: "custom" },
      ],
      `Feriado "${name.trim()}" adicionado.`,
    );
    if (ok) {
      setDate("");
      setName("");
    }
  };

  const handleRemove = async (targetDate: string) => {
    await persistHolidays(
      semester.holidays.filter((h) => h.date !== targetDate),
      "Feriado removido do calendário.",
    );
  };

  const handleSyncNationals = async () => {
    if (!semester.startDate || !semester.endDate) {
      setErrorMsg("Defina início e fim do semestre para importar feriados nacionais.");
      return;
    }
    const nationals = getNationalHolidaysInRange(
      semester.startDate,
      semester.endDate,
    );
    const byDate = new Map<string, Holiday>();
    for (const h of nationals) byDate.set(h.date, h);
    for (const h of semester.holidays) byDate.set(h.date, h);
    await persistHolidays(
      Array.from(byDate.values()),
      `${nationals.length} feriados nacionais sincronizados.`,
    );
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-lg">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <CalendarOffIcon className="size-4 text-primary" aria-hidden="true" />
            Feriados e recessos — {semester.name}
          </DialogTitle>
          <DialogDescription>
            Dias cadastrados aqui são descontados automaticamente das disciplinas
            em modo calendário e geram alerta ao lançar faltas.
          </DialogDescription>
        </DialogHeader>

        {errorMsg ? (
          <Alert variant="destructive">
            <AlertDescription>{errorMsg}</AlertDescription>
          </Alert>
        ) : null}

        <form onSubmit={handleAddCustom} className="flex flex-col gap-3">
          <FieldGroup>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-[165px_1fr_auto] sm:items-end">
              <Field>
                <FieldLabel htmlFor="hol-date">Data</FieldLabel>
                <DatePicker
                  id="hol-date"
                  value={date}
                  onChange={setDate}
                  placeholder="Escolher data"
                />
              </Field>
              <Field>
                <FieldLabel htmlFor="hol-name">Feriado / recesso local</FieldLabel>
                <Input
                  id="hol-name"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ex.: Aniversário da cidade / Emenda"
                  required
                />
              </Field>
              <Button type="submit" className="cursor-pointer">
                <PlusIcon data-icon="inline-start" aria-hidden="true" />
                Adicionar
              </Button>
            </div>
          </FieldGroup>
        </form>

        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-muted-foreground">
            {plural(semester.holidays.length, "data cadastrada", "datas cadastradas")}
          </span>
          {semester.startDate && semester.endDate ? (
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleSyncNationals}
              className="cursor-pointer"
            >
              <SparklesIcon data-icon="inline-start" aria-hidden="true" />
              Restaurar feriados nacionais BR
            </Button>
          ) : null}
        </div>

        <Separator />

        <div className="flex max-h-64 flex-col gap-2 overflow-y-auto pr-1">
          {semester.holidays.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhum feriado cadastrado neste semestre.
            </p>
          ) : (
            semester.holidays.map((h) => (
              <div
                key={h.date}
                className="flex items-center justify-between gap-3 rounded-xl border bg-muted/30 px-3 py-2"
              >
                <div className="flex flex-col gap-0.5">
                  <div className="flex items-center gap-2">
                    <span className="font-mono text-xs font-semibold tabular-nums">
                      {formatIsoDateBr(h.date)} ({WEEKDAY_SHORT[getWeekday(h.date)]})
                    </span>
                    <Badge
                      variant={h.source === "national" ? "secondary" : "outline"}
                    >
                      {h.source === "national" ? "Nacional" : "Customizado"}
                    </Badge>
                  </div>
                  <span className="text-sm">{h.name}</span>
                </div>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  onClick={() => handleRemove(h.date)}
                  aria-label={`Remover feriado ${h.name}`}
                  className="cursor-pointer text-muted-foreground hover:text-destructive"
                >
                  <Trash2Icon aria-hidden="true" />
                </Button>
              </div>
            ))
          )}
        </div>
      </DialogContent>
    </Dialog>
  );
}
