"use client";

import * as React from "react";
import {
  AlertTriangleIcon,
  CalendarPlusIcon,
  PencilIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { calculateAttendance } from "@/core/attendance";
import { getWeekday, inspectAbsenceDate } from "@/core/calendar";
import type { Absence, Semester, Subject } from "@/core/types";
import { isValidIsoDate } from "@/core/validation";
import { useQuorum } from "@/hooks/use-quorum";
import {
  WEEKDAY_SHORT,
  createId,
  formatIsoDateBr,
  formatPercent,
  plural,
  todayIsoLocal,
} from "@/lib/format";
import {
  AttendanceStatusBadge,
  getStatusBarClass,
} from "@/components/app/status-badge";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { cn } from "@/lib/utils";

interface AbsencePanelProps {
  subject: Subject;
  semester: Semester;
  absences: Absence[];
}

export function AbsencePanel({
  subject,
  semester,
  absences,
}: AbsencePanelProps) {
  const { saveAbsence, deleteAbsence } = useQuorum();
  const attendance = calculateAttendance(subject, absences, semester);

  const [date, setDate] = React.useState(todayIsoLocal());
  const [classesMissed, setClassesMissed] = React.useState("1");
  const [note, setNote] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  const [editingAbsence, setEditingAbsence] = React.useState<Absence | null>(
    null,
  );
  const [editDate, setEditDate] = React.useState("");
  const [editClassesMissed, setEditClassesMissed] = React.useState("1");
  const [editNote, setEditNote] = React.useState("");
  const [editErrorMsg, setEditErrorMsg] = React.useState<string | null>(null);
  const [editSubmitting, setEditSubmitting] = React.useState(false);

  const inspection = React.useMemo(() => {
    if (!isValidIsoDate(date)) return null;
    try {
      return inspectAbsenceDate(date, semester, subject);
    } catch {
      return null;
    }
  }, [date, semester, subject]);

  const editInspection = React.useMemo(() => {
    if (!editingAbsence || !isValidIsoDate(editDate)) return null;
    try {
      return inspectAbsenceDate(editDate, semester, subject);
    } catch {
      return null;
    }
  }, [editingAbsence, editDate, semester, subject]);

  const handleDateChange = (nextDate: string) => {
    setDate(nextDate);
    if (isValidIsoDate(nextDate)) {
      const info = inspectAbsenceDate(nextDate, semester, subject);
      setClassesMissed(String(info.suggestedClasses));
    }
  };

  const semesterRef = React.useRef(semester);
  const subjectRef = React.useRef(subject);
  semesterRef.current = semester;
  subjectRef.current = subject;

  const resetForm = React.useCallback(() => {
    const today = todayIsoLocal();
    setDate(today);
    const info = inspectAbsenceDate(today, semesterRef.current, subjectRef.current);
    setClassesMissed(String(info.suggestedClasses));
    setNote("");
    setErrorMsg(null);
  }, []);

  React.useEffect(() => {
    resetForm();
    setEditingAbsence(null);
  }, [subject.id, resetForm]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    const payload: Absence = {
      id: createId("abs"),
      subjectId: subject.id,
      date,
      classesMissed: Number(classesMissed),
      note: note.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const res = await saveAbsence(payload);
    if (!res.ok) {
      setErrorMsg(res.error.message);
      return;
    }
    toast.success(
      `Falta registrada (${plural(payload.classesMissed, "aula", "aulas")} · ${payload.classesMissed * subject.hoursPerClass}h).`,
    );
    resetForm();
  };

  const handleOpenEdit = (abs: Absence) => {
    setEditingAbsence(abs);
    setEditDate(abs.date);
    setEditClassesMissed(String(abs.classesMissed));
    setEditNote(abs.note ?? "");
    setEditErrorMsg(null);
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingAbsence) return;
    setEditErrorMsg(null);

    const payload: Absence = {
      id: editingAbsence.id,
      subjectId: subject.id,
      date: editDate,
      classesMissed: Number(editClassesMissed),
      note: editNote.trim() || undefined,
      createdAt: editingAbsence.createdAt,
    };

    setEditSubmitting(true);
    try {
      const res = await saveAbsence(payload);
      if (!res.ok) {
        setEditErrorMsg(res.error.message);
        return;
      }
      toast.success("Registro de falta atualizado.");
      setEditingAbsence(null);
    } finally {
      setEditSubmitting(false);
    }
  };

  const handleDelete = async (id: string) => {
    await deleteAbsence(id);
    if (editingAbsence?.id === id) setEditingAbsence(null);
    toast.success("Falta removida.");
  };

  return (
    <div className="flex flex-col gap-4">
      {attendance.ok ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Card className="rounded-2xl">
            <CardHeader className="pb-1">
              <CardDescription>Presença atual</CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {formatPercent(attendance.value.attendancePct)}
              </CardTitle>
            </CardHeader>
            <CardContent className="flex flex-col gap-1.5">
              <div className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className={cn(
                    "h-full rounded-full",
                    getStatusBarClass(attendance.value.status),
                  )}
                  style={{
                    width: `${Math.min(100, Math.max(0, attendance.value.attendancePct))}%`,
                  }}
                />
              </div>
              <AttendanceStatusBadge status={attendance.value.status} />
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader className="pb-1">
              <CardDescription>Faltas lançadas</CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {attendance.value.totalClassesMissed}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {attendance.value.totalClassesMissed === 1 ? "aula" : "aulas"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-muted-foreground tabular-nums">
              {attendance.value.totalHoursMissed}h de{" "}
              {attendance.value.effectiveTotalHours}h totais
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader className="pb-1">
              <CardDescription>Margem restante</CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {attendance.value.remainingClasses}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {attendance.value.remainingClasses === 1 ? "aula" : "aulas"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-muted-foreground tabular-nums">
              {attendance.value.remainingHours}h livres ({subject.hoursPerClass}h/aula)
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader className="pb-1">
              <CardDescription>Limite ({subject.minAttendancePct}%)</CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {attendance.value.maxAllowedClasses}
                <span className="ml-1 text-sm font-normal text-muted-foreground">
                  {attendance.value.maxAllowedClasses === 1 ? "aula" : "aulas"}
                </span>
              </CardTitle>
            </CardHeader>
            <CardContent className="font-mono text-xs text-muted-foreground tabular-nums">
              Máx {attendance.value.maxAllowedHours}h ·{" "}
              {plural(attendance.value.effectiveTotalClasses, "aula", "aulas")} no semestre
            </CardContent>
          </Card>
        </div>
      ) : (
        <Alert variant="destructive">
          <AlertDescription>{attendance.error.message}</AlertDescription>
        </Alert>
      )}

      {attendance.ok && attendance.value.exceededTotalHours ? (
        <Alert variant="destructive">
          <AlertTriangleIcon className="size-4" aria-hidden="true" />
          <AlertDescription>
            O total de horas perdidas ({attendance.value.totalHoursMissed}h)
            ultrapassou a carga horária total da disciplina (
            {attendance.value.effectiveTotalHours}h). Presença travada em 0%.
          </AlertDescription>
        </Alert>
      ) : null}

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <CalendarPlusIcon className="size-4 text-primary" aria-hidden="true" />
            Registrar falta
          </CardTitle>
          <CardDescription>
            Cada aula nesta disciplina vale {subject.hoursPerClass}h. Ao escolher
            a data, o número de aulas da grade do dia é sugerido automaticamente.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {errorMsg ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          ) : null}

          {inspection?.isHoliday ? (
            <Alert className="border-status-warn-border bg-status-warn-surface text-status-warn">
              <AlertTriangleIcon className="size-4" aria-hidden="true" />
              <AlertDescription className="text-status-warn">
                Aviso: {formatIsoDateBr(date)} está marcado como feriado (
                <strong>{inspection.holidayName}</strong>). Você ainda pode salvar
                caso tenha ocorrido reposição.
              </AlertDescription>
            </Alert>
          ) : null}

          {inspection?.isOutsideSemester ? (
            <Alert className="border-status-warn-border bg-status-warn-surface text-status-warn">
              <AlertTriangleIcon className="size-4" aria-hidden="true" />
              <AlertDescription className="text-status-warn">
                Aviso: {formatIsoDateBr(date)} está fora do período letivo do
                semestre ({formatIsoDateBr(semester.startDate)} →{" "}
                {formatIsoDateBr(semester.endDate)}).
              </AlertDescription>
            </Alert>
          ) : null}

          {inspection &&
          !inspection.isHoliday &&
          !inspection.isScheduledDay &&
          subject.schedule.length > 0 ? (
            <Alert className="border-status-warn-border bg-status-warn-surface text-status-warn">
              <AlertTriangleIcon className="size-4" aria-hidden="true" />
              <AlertDescription className="text-status-warn">
                Aviso: {formatIsoDateBr(date)} ({WEEKDAY_SHORT[getWeekday(date)]})
                não está na grade semanal desta disciplina.
              </AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={handleSubmit} className="flex flex-col gap-3">
            <FieldGroup>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-[160px_140px_1fr_auto] sm:items-end">
                <Field>
                  <FieldLabel htmlFor="abs-date">Data</FieldLabel>
                  <Input
                    id="abs-date"
                    type="date"
                    value={date}
                    onChange={(e) => handleDateChange(e.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="abs-qty">
                    Aulas ({Number(classesMissed || 0) * subject.hoursPerClass}h)
                  </FieldLabel>
                  <Input
                    id="abs-qty"
                    type="number"
                    min="1"
                    step="1"
                    value={classesMissed}
                    onChange={(e) => setClassesMissed(e.target.value)}
                    className="font-mono"
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="abs-note">Observação (opcional)</FieldLabel>
                  <Input
                    id="abs-note"
                    value={note}
                    onChange={(e) => setNote(e.target.value)}
                    placeholder="Ex.: Consulta médica, viagem..."
                  />
                </Field>
                <div className="flex items-center gap-2">
                  <Button type="submit" className="cursor-pointer">
                    Lançar falta
                  </Button>
                </div>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Histórico de faltas</CardTitle>
        </CardHeader>
        <CardContent>
          {absences.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhuma falta registrada nesta disciplina até o momento.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Data</TableHead>
                    <TableHead>Aulas / Horas</TableHead>
                    <TableHead>Observação</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {absences.map((abs) => (
                    <TableRow key={abs.id}>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {formatIsoDateBr(abs.date)} ({WEEKDAY_SHORT[getWeekday(abs.date)]})
                      </TableCell>
                      <TableCell className="font-mono text-xs tabular-nums">
                        {abs.classesMissed} aula{abs.classesMissed > 1 ? "s" : ""} (
                        {abs.classesMissed * subject.hoursPerClass}h)
                      </TableCell>
                      <TableCell className="text-sm text-muted-foreground">
                        {abs.note || "—"}
                      </TableCell>
                      <TableCell className="text-right">
                        <div className="inline-flex items-center gap-1">
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleOpenEdit(abs)}
                            aria-label={`Editar falta de ${abs.date}`}
                            className="cursor-pointer"
                          >
                            <PencilIcon aria-hidden="true" />
                          </Button>
                          <Button
                            type="button"
                            variant="ghost"
                            size="icon-sm"
                            onClick={() => handleDelete(abs.id)}
                            aria-label={`Excluir falta de ${abs.date}`}
                            className="cursor-pointer text-muted-foreground hover:text-destructive"
                          >
                            <Trash2Icon aria-hidden="true" />
                          </Button>
                        </div>
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog
        open={Boolean(editingAbsence)}
        onOpenChange={(open) => {
          if (!open) setEditingAbsence(null);
        }}
      >
        <DialogContent className="sm:max-w-md">
          <form onSubmit={handleEditSubmit} className="flex flex-col gap-4">
            <DialogHeader>
              <DialogTitle className="flex items-center gap-2">
                <PencilIcon className="size-4 text-primary" aria-hidden="true" />
                Editar falta
              </DialogTitle>
              <DialogDescription>
                Altere a data, quantidade de aulas ({subject.hoursPerClass}h/aula)
                ou observação deste registro.
              </DialogDescription>
            </DialogHeader>

            {editErrorMsg ? (
              <Alert variant="destructive">
                <AlertDescription>{editErrorMsg}</AlertDescription>
              </Alert>
            ) : null}

            {editInspection?.isHoliday ? (
              <Alert className="border-status-warn-border bg-status-warn-surface text-status-warn">
                <AlertTriangleIcon className="size-4" aria-hidden="true" />
                <AlertDescription className="text-status-warn">
                  Aviso: {formatIsoDateBr(editDate)} está marcado como feriado (
                  <strong>{editInspection.holidayName}</strong>).
                </AlertDescription>
              </Alert>
            ) : null}

            {editInspection?.isOutsideSemester ? (
              <Alert className="border-status-warn-border bg-status-warn-surface text-status-warn">
                <AlertTriangleIcon className="size-4" aria-hidden="true" />
                <AlertDescription className="text-status-warn">
                  Aviso: {formatIsoDateBr(editDate)} está fora do período do
                  semestre ({formatIsoDateBr(semester.startDate)} →{" "}
                  {formatIsoDateBr(semester.endDate)}).
                </AlertDescription>
              </Alert>
            ) : null}

            {editInspection &&
            !editInspection.isHoliday &&
            !editInspection.isScheduledDay &&
            subject.schedule.length > 0 ? (
              <Alert className="border-status-warn-border bg-status-warn-surface text-status-warn">
                <AlertTriangleIcon className="size-4" aria-hidden="true" />
                <AlertDescription className="text-status-warn">
                  Aviso: {formatIsoDateBr(editDate)} (
                  {WEEKDAY_SHORT[getWeekday(editDate)]}) não está na grade
                  semanal desta disciplina.
                </AlertDescription>
              </Alert>
            ) : null}

            <FieldGroup>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Field>
                  <FieldLabel htmlFor="edit-abs-date">Data</FieldLabel>
                  <Input
                    id="edit-abs-date"
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="edit-abs-qty">
                    Aulas ({Number(editClassesMissed || 0) * subject.hoursPerClass}h)
                  </FieldLabel>
                  <Input
                    id="edit-abs-qty"
                    type="number"
                    min="1"
                    step="1"
                    value={editClassesMissed}
                    onChange={(e) => setEditClassesMissed(e.target.value)}
                    className="font-mono"
                    required
                  />
                </Field>
              </div>

              <Field>
                <FieldLabel htmlFor="edit-abs-note">
                  Observação (opcional)
                </FieldLabel>
                <Input
                  id="edit-abs-note"
                  value={editNote}
                  onChange={(e) => setEditNote(e.target.value)}
                  placeholder="Ex.: Consulta médica, viagem..."
                />
              </Field>
            </FieldGroup>

            <DialogFooter>
              <Button
                type="button"
                variant="outline"
                onClick={() => setEditingAbsence(null)}
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                disabled={editSubmitting}
                className="cursor-pointer"
              >
                Salvar alterações
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
