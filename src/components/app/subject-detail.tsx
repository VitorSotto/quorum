"use client";

import * as React from "react";
import { ArrowLeftIcon, PencilIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import type { Absence, GradeVariable, Semester, Subject } from "@/core/types";
import { useQuorum } from "@/hooks/use-quorum";
import { WEEKDAY_SHORT } from "@/lib/format";
import { AbsencePanel } from "@/components/app/absence-panel";
import { GradesPanel } from "@/components/app/grades-panel";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";

interface SubjectDetailProps {
  subject: Subject;
  semester: Semester;
  absences: Absence[];
  variables: GradeVariable[];
  onBack: () => void;
  onEdit: () => void;
}

export function SubjectDetail({
  subject,
  semester,
  absences,
  variables,
  onBack,
  onEdit,
}: SubjectDetailProps) {
  const { deleteSubject } = useQuorum();

  const handleDelete = async () => {
    await deleteSubject(subject.id);
    toast.success(`Disciplina "${subject.name}" excluída.`);
    onBack();
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border bg-card p-4">
        <div className="flex items-center gap-3 min-w-0">
          <Button
            type="button"
            variant="outline"
            size="icon-sm"
            onClick={onBack}
            aria-label="Voltar para visão geral"
            className="cursor-pointer shrink-0"
          >
            <ArrowLeftIcon aria-hidden="true" />
          </Button>
          <div className="flex min-w-0 flex-col gap-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="truncate font-heading text-xl font-bold">
                {subject.name}
              </h2>
              {subject.code ? (
                <Badge variant="secondary" className="font-mono text-xs">
                  {subject.code}
                </Badge>
              ) : null}
              <Badge variant="outline" className="text-xs">
                {subject.workloadMode === "calendar" ? "Calendário" : "Manual"}
              </Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              {subject.schedule.length > 0
                ? subject.schedule
                    .map(
                      (m) =>
                        `${WEEKDAY_SHORT[m.weekday]} (${m.classesCount}×${subject.hoursPerClass}h)`,
                    )
                    .join(" · ")
                : `${subject.totalHours}h totais (${subject.hoursPerClass}h/aula)`}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onEdit}
            className="cursor-pointer"
          >
            <PencilIcon data-icon="inline-start" aria-hidden="true" />
            Editar
          </Button>

          <AlertDialog>
            <AlertDialogTrigger
              render={
                <Button
                  type="button"
                  variant="destructive"
                  size="sm"
                  className="cursor-pointer"
                />
              }
            >
              <Trash2Icon data-icon="inline-start" aria-hidden="true" />
              Excluir
            </AlertDialogTrigger>
            <AlertDialogContent>
              <AlertDialogHeader>
                <AlertDialogTitle>
                  Excluir &ldquo;{subject.name}&rdquo;?
                </AlertDialogTitle>
                <AlertDialogDescription>
                  Esta ação remove permanentemente todas as faltas e avaliações
                  vinculadas a esta disciplina.
                </AlertDialogDescription>
              </AlertDialogHeader>
              <AlertDialogFooter>
                <AlertDialogCancel>Cancelar</AlertDialogCancel>
                <AlertDialogAction onClick={handleDelete}>
                  Excluir disciplina
                </AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </div>
      </div>

      <Tabs defaultValue="absences" className="flex flex-col gap-4">
        <TabsList className="w-fit">
          <TabsTrigger value="absences" className="cursor-pointer">
            Faltas &amp; Frequência ({absences.length})
          </TabsTrigger>
          <TabsTrigger value="grades" className="cursor-pointer">
            Notas &amp; Simulador ({variables.length})
          </TabsTrigger>
        </TabsList>

        <TabsContent value="absences">
          <AbsencePanel
            subject={subject}
            semester={semester}
            absences={absences}
          />
        </TabsContent>

        <TabsContent value="grades">
          <GradesPanel subject={subject} variables={variables} />
        </TabsContent>
      </Tabs>
    </div>
  );
}
