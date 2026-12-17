"use client";

import { CalendarRangeIcon } from "lucide-react";
import type { Subject, Weekday } from "@/core/types";
import { ACADEMIC_WEEKDAYS, WEEKDAY_FULL, WEEKDAY_SHORT } from "@/lib/format";
import { Badge } from "@/components/ui/badge";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";

interface WeeklyScheduleProps {
  subjects: Subject[];
  selectedSubjectId?: string | null;
  onSelectSubject: (subjectId: string) => void;
}

export function WeeklySchedule({
  subjects,
  selectedSubjectId,
  onSelectSubject,
}: WeeklyScheduleProps) {
  const byDay = ACADEMIC_WEEKDAYS.map((day: Weekday) => {
    const entries = subjects
      .map((sub) => {
        const meeting = sub.schedule.find((m) => m.weekday === day);
        return meeting ? { subject: sub, meeting } : null;
      })
      .filter((x): x is NonNullable<typeof x> => x !== null);
    return { day, entries };
  });

  const totalWeeklyHours = subjects.reduce(
    (acc, sub) =>
      acc +
      sub.schedule.reduce((s, m) => s + m.classesCount * sub.hoursPerClass, 0),
    0,
  );

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <CalendarRangeIcon className="size-4 text-primary" aria-hidden="true" />
          Grade Semanal
        </CardTitle>
        <CardDescription>
          Distribuição de aulas configuradas por dia da semana
        </CardDescription>
        <CardAction>
          <Badge variant="secondary" className="font-mono tabular-nums">
            {totalWeeklyHours}h / semana
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent>
        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
          {byDay.map(({ day, entries }) => (
            <div
              key={day}
              className="flex min-h-28 flex-col gap-2 rounded-xl border bg-muted/30 p-2.5"
            >
              <div className="flex items-center justify-between">
                <span
                  className="font-heading text-xs font-semibold uppercase tracking-wide text-muted-foreground"
                  title={WEEKDAY_FULL[day]}
                >
                  {WEEKDAY_SHORT[day]}
                </span>
                {entries.length > 0 ? (
                  <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                    {entries.reduce((s, e) => s + e.meeting.classesCount, 0)}a
                  </span>
                ) : null}
              </div>

              {entries.length === 0 ? (
                <span className="my-auto text-center text-xs text-muted-foreground/60">
                  Livre
                </span>
              ) : (
                <div className="flex flex-col gap-1.5">
                  {entries.map(({ subject, meeting }) => {
                    const isSelected = subject.id === selectedSubjectId;
                    return (
                      <button
                        key={subject.id}
                        type="button"
                        onClick={() => onSelectSubject(subject.id)}
                        className={`flex cursor-pointer flex-col gap-0.5 rounded-lg border px-2 py-1.5 text-left transition-colors ${
                          isSelected
                            ? "border-primary bg-accent text-accent-foreground"
                            : "border-border bg-card hover:border-primary/50"
                        }`}
                      >
                        <span className="truncate text-xs font-semibold">
                          {subject.name}
                        </span>
                        <span className="font-mono text-[11px] text-muted-foreground tabular-nums">
                          {meeting.classesCount} aula
                          {meeting.classesCount > 1 ? "s" : ""} ·{" "}
                          {meeting.classesCount * subject.hoursPerClass}h
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          ))}
        </div>
      </CardContent>
    </Card>
  );
}
