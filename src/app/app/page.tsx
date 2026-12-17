"use client";

import * as React from "react";
import Link from "next/link";
import {
  CalendarDaysIcon,
  CalendarOffIcon,
  CalendarRangeIcon,
  HardDriveIcon,
  HomeIcon,
  LayoutGridIcon,
  MenuIcon,
  PencilIcon,
  PlusIcon,
  SparklesIcon,
  TargetIcon,
  Trash2Icon,
} from "lucide-react";
import { toast } from "sonner";
import { calculateAttendance } from "@/core/attendance";
import { simulateGoal } from "@/core/simulator";
import type { Semester, Subject } from "@/core/types";
import { QuorumProvider, useQuorum } from "@/hooks/use-quorum";
import { formatDecimal, formatIsoDateBr, plural } from "@/lib/format";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { DataActions } from "@/components/app/data-actions";
import { HolidaysDialog } from "@/components/app/holidays-dialog";
import { SemesterDialog } from "@/components/app/semester-dialog";
import { SubjectCard } from "@/components/app/subject-card";
import { SubjectDetail } from "@/components/app/subject-detail";
import { SubjectDialog } from "@/components/app/subject-dialog";
import { WeeklySchedule } from "@/components/app/weekly-schedule";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Separator } from "@/components/ui/separator";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";

type NavSection = "overview" | "schedule";

function QuorumWorkspace() {
  const {
    semesters,
    activeSemester,
    subjects,
    absencesBySubject,
    variablesBySubject,
    runtimeTarget,
    isLoading,
    storageError,
    refresh,
    selectSemester,
    deleteSemester,
    loadDemoData,
  } = useQuorum();

  const semesterItems = React.useMemo(
    () =>
      Object.fromEntries(semesters.map((s) => [s.id, s.name])) as Record<
        string,
        string
      >,
    [semesters],
  );

  const [section, setSection] = React.useState<NavSection>("overview");
  const [selectedSubjectId, setSelectedSubjectId] = React.useState<string | null>(
    null,
  );
  const [mobileMenuOpen, setMobileMenuOpen] = React.useState(false);

  const [semesterDialogOpen, setSemesterDialogOpen] = React.useState(false);
  const [editingSemester, setEditingSemester] = React.useState<Semester | null>(
    null,
  );
  const [confirmDeleteSem, setConfirmDeleteSem] = React.useState(false);

  const [holidaysDialogOpen, setHolidaysDialogOpen] = React.useState(false);
  const [subjectDialogOpen, setSubjectDialogOpen] = React.useState(false);
  const [editingSubject, setEditingSubject] = React.useState<Subject | null>(
    null,
  );

  const selectedSubject = React.useMemo(
    () => subjects.find((s) => s.id === selectedSubjectId) ?? null,
    [subjects, selectedSubjectId],
  );

  React.useEffect(() => {
    if (selectedSubjectId && !subjects.some((s) => s.id === selectedSubjectId)) {
      setSelectedSubjectId(null);
    }
  }, [subjects, selectedSubjectId]);

  const kpis = React.useMemo(() => {
    if (!activeSemester) {
      return { safe: 0, warn: 0, fail: 0, priorityGoal: null as null | { subjectName: string; variableName: string; requiredScore: number; subjectId: string } };
    }
    let safe = 0;
    let warn = 0;
    let fail = 0;
    let priorityGoal: {
      subjectName: string;
      variableName: string;
      requiredScore: number;
      subjectId: string;
    } | null = null;

    for (const sub of subjects) {
      const att = calculateAttendance(
        sub,
        absencesBySubject[sub.id] ?? [],
        activeSemester,
      );
      if (att.ok) {
        if (att.value.status === "seguro") safe++;
        else if (att.value.status === "atencao") warn++;
        else fail++;
      }

      const sim = simulateGoal(sub, variablesBySubject[sub.id] ?? []);
      if (sim.ok && sim.value.status === "alcancavel") {
        if (
          !priorityGoal ||
          sim.value.requiredScore > priorityGoal.requiredScore
        ) {
          priorityGoal = {
            subjectName: sub.name,
            variableName: sim.value.variableName,
            requiredScore: sim.value.requiredScore,
            subjectId: sub.id,
          };
        }
      }
    }

    return { safe, warn, fail, priorityGoal };
  }, [activeSemester, subjects, absencesBySubject, variablesBySubject]);

  const handleDeleteSemester = async () => {
    if (!activeSemester) return;
    const removedName = activeSemester.name;
    await deleteSemester(activeSemester.id);
    setConfirmDeleteSem(false);
    toast.success(`Semestre "${removedName}" excluído.`);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col gap-4">
      <div className="flex items-center justify-between gap-2">
        {runtimeTarget === "tauri" ? (
          <div className="flex items-center gap-2.5">
            <BrandMark />
            <div className="flex flex-col">
              <span className="font-heading text-lg font-bold leading-none">
                Quorum
              </span>
              <span className="text-[11px] text-muted-foreground">
                Faltas &amp; Notas
              </span>
            </div>
          </div>
        ) : (
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <div className="flex flex-col">
              <span className="font-heading text-lg font-bold leading-none">
                Quorum
              </span>
              <span className="text-[11px] text-muted-foreground">
                Faltas &amp; Notas
              </span>
            </div>
          </Link>
        )}
        <ThemeToggle />
      </div>

      <Separator />

      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between">
          <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
            Semestre
          </span>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={() => {
              setEditingSemester(null);
              setSemesterDialogOpen(true);
            }}
            className="cursor-pointer"
          >
            <PlusIcon data-icon="inline-start" aria-hidden="true" />
            Novo
          </Button>
        </div>

        {semesters.length > 0 && activeSemester ? (
          <div className="flex flex-col gap-2">
            <Select
              value={activeSemester.id}
              items={semesterItems}
              onValueChange={(val) => {
                if (val) {
                  setSelectedSubjectId(null);
                  void selectSemester(val);
                }
              }}
            >
              <SelectTrigger className="w-full">
                <SelectValue>{activeSemester.name}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectGroup>
                  {semesters.map((s) => (
                    <SelectItem key={s.id} value={s.id}>
                      {s.name}
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <div className="flex items-center gap-1.5">
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => {
                  setEditingSemester(activeSemester);
                  setSemesterDialogOpen(true);
                }}
                className="flex-1 cursor-pointer"
              >
                <PencilIcon data-icon="inline-start" aria-hidden="true" />
                Editar
              </Button>
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={() => setConfirmDeleteSem(true)}
                aria-label="Excluir semestre ativo"
                className="cursor-pointer text-muted-foreground hover:text-destructive"
              >
                <Trash2Icon aria-hidden="true" />
              </Button>
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">
            Nenhum semestre cadastrado.
          </p>
        )}
      </div>

      <Separator />

      <nav className="flex flex-col gap-1" aria-label="Navegação principal">
        <Button
          type="button"
          variant={section === "overview" && !selectedSubject ? "secondary" : "ghost"}
          onClick={() => {
            setSection("overview");
            setSelectedSubjectId(null);
            setMobileMenuOpen(false);
          }}
          className="w-full justify-start cursor-pointer"
        >
          <LayoutGridIcon data-icon="inline-start" aria-hidden="true" />
          Visão Geral
        </Button>

        <Button
          type="button"
          variant={section === "schedule" && !selectedSubject ? "secondary" : "ghost"}
          disabled={!activeSemester}
          onClick={() => {
            setSection("schedule");
            setSelectedSubjectId(null);
            setMobileMenuOpen(false);
          }}
          className="w-full justify-start cursor-pointer"
        >
          <CalendarRangeIcon data-icon="inline-start" aria-hidden="true" />
          Grade Semanal
        </Button>

        <Button
          type="button"
          variant="ghost"
          disabled={!activeSemester}
          onClick={() => {
            setHolidaysDialogOpen(true);
            setMobileMenuOpen(false);
          }}
          className="w-full justify-between cursor-pointer"
        >
          <span className="flex items-center gap-2">
            <CalendarOffIcon className="size-4" aria-hidden="true" />
            Feriados &amp; Recessos
          </span>
          {activeSemester ? (
            <Badge variant="secondary" className="font-mono text-[11px]">
              {activeSemester.holidays.length}
            </Badge>
          ) : null}
        </Button>
      </nav>

      <div className="mt-auto flex flex-col gap-3 pt-4">
        <Separator />
        <DataActions compact />
        <Separator />
        <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="flex items-center gap-1.5 font-mono">
            <HardDriveIcon className="size-3.5 text-primary" aria-hidden="true" />
            {runtimeTarget === "tauri" ? "Desktop · SQLite" : "Web · IndexedDB"}
          </span>
          {runtimeTarget !== "tauri" ? (
            <Link
              href="/"
              className="inline-flex items-center gap-1 hover:text-foreground"
            >
              <HomeIcon className="size-3.5" aria-hidden="true" />
              Início
            </Link>
          ) : null}
        </div>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-background">
      {/* Mobile Header */}
      <header className="sticky top-0 z-30 flex items-center justify-between border-b bg-card/90 px-4 py-3 backdrop-blur-sm lg:hidden">
        <div className="flex items-center gap-2.5">
          <Sheet open={mobileMenuOpen} onOpenChange={setMobileMenuOpen}>
            <SheetTrigger
              render={
                <Button
                  type="button"
                  variant="outline"
                  size="icon-sm"
                  aria-label="Abrir menu"
                  className="cursor-pointer"
                />
              }
            >
              <MenuIcon aria-hidden="true" />
            </SheetTrigger>
            <SheetContent side="left" className="w-72 p-4">
              <SheetHeader className="sr-only">
                <SheetTitle>Menu Quorum</SheetTitle>
              </SheetHeader>
              {sidebarContent}
            </SheetContent>
          </Sheet>
          <BrandMark size="sm" />
          <span className="font-heading text-base font-bold">
            {activeSemester ? `Quorum · ${activeSemester.name}` : "Quorum"}
          </span>
        </div>
        <ThemeToggle />
      </header>

      <div className="mx-auto grid max-w-7xl grid-cols-1 gap-5 p-4 lg:grid-cols-[268px_1fr] lg:p-6">
        {/* Desktop Sidebar */}
        <aside className="hidden lg:block">
          <div className="sticky top-6 flex h-[calc(100vh-3rem)] flex-col rounded-2xl border bg-sidebar p-4 shadow-xs">
            {sidebarContent}
          </div>
        </aside>

        {/* Main Bento Canvas */}
        <main className="flex min-w-0 flex-col gap-5">
          {isLoading ? (
            <Card className="rounded-2xl">
              <CardContent className="py-12 text-center text-sm text-muted-foreground">
                Carregando dados locais...
              </CardContent>
            </Card>
          ) : storageError ? (
            <Card className="rounded-2xl border-status-danger-border bg-status-danger-surface">
              <CardHeader className="flex flex-col items-center gap-2 text-center">
                <CardTitle className="text-lg text-status-danger">
                  Erro ao acessar armazenamento local
                </CardTitle>
                <CardDescription className="mx-auto max-w-md text-status-danger/90">
                  {storageError}
                </CardDescription>
              </CardHeader>
              <CardContent className="flex justify-center pb-6">
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => void refresh()}
                  className="cursor-pointer"
                >
                  Tentar novamente
                </Button>
              </CardContent>
            </Card>
          ) : !activeSemester ? (
            <Card className="rounded-2xl border-dashed">
              <CardHeader className="flex flex-col items-center gap-2 text-center">
                <BrandMark size="lg" />
                <CardTitle className="mt-1 text-2xl">
                  Bem-vindo ao Quorum
                </CardTitle>
                <CardDescription className="mx-auto max-w-md">
                  Seus dados ficam salvos 100% localmente no seu dispositivo.
                  Crie seu primeiro semestre ou carregue o exemplo de 2026/2
                  para explorar o controle de faltas, feriados, fórmulas e
                  simulador de meta.
                </CardDescription>
              </CardHeader>
              <CardContent className="flex flex-wrap justify-center gap-3 pb-8">
                <Button
                  type="button"
                  onClick={async () => {
                    try {
                      await loadDemoData();
                      toast.success("Semestre de demonstração 2026/2 carregado.");
                    } catch {
                      // erro já reportado via toast em useQuorum
                    }
                  }}
                  className="cursor-pointer"
                >
                  <SparklesIcon data-icon="inline-start" aria-hidden="true" />
                  Carregar Modo Demonstração
                </Button>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => {
                    setEditingSemester(null);
                    setSemesterDialogOpen(true);
                  }}
                  className="cursor-pointer"
                >
                  <PlusIcon data-icon="inline-start" aria-hidden="true" />
                  Criar primeiro semestre
                </Button>
              </CardContent>
            </Card>
          ) : selectedSubject ? (
            <SubjectDetail
              subject={selectedSubject}
              semester={activeSemester}
              absences={absencesBySubject[selectedSubject.id] ?? []}
              variables={variablesBySubject[selectedSubject.id] ?? []}
              onBack={() => setSelectedSubjectId(null)}
              onEdit={() => {
                setEditingSubject(selectedSubject);
                setSubjectDialogOpen(true);
              }}
            />
          ) : (
            <>
              {/* Bento KPI Strip */}
              <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
                <Card className="rounded-2xl">
                  <CardHeader className="pb-1">
                    <CardDescription className="flex items-center gap-1.5">
                      <CalendarDaysIcon className="size-3.5 text-primary" aria-hidden="true" />
                      Semestre ativo
                    </CardDescription>
                    <CardTitle className="text-2xl">
                      {activeSemester.name}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
                    <span className="font-mono tabular-nums">
                      {activeSemester.startDate && activeSemester.endDate
                        ? `${formatIsoDateBr(activeSemester.startDate)} → ${formatIsoDateBr(activeSemester.endDate)}`
                        : "Calendário não definido"}
                    </span>
                    <button
                      type="button"
                      onClick={() => setHolidaysDialogOpen(true)}
                      className="cursor-pointer font-medium text-primary hover:underline"
                    >
                      {plural(activeSemester.holidays.length, "feriado", "feriados")}
                    </button>
                  </CardContent>
                </Card>

                <Card className="rounded-2xl">
                  <CardHeader className="pb-1">
                    <CardDescription>Frequência do semestre</CardDescription>
                    <CardTitle className="text-xl">
                      {subjects.length === 0 ? (
                        "Nenhuma disciplina"
                      ) : (
                        <span className="flex flex-wrap items-center gap-2 text-base">
                          <span className="text-status-safe">
                            {kpis.safe} segura{kpis.safe === 1 ? "" : "s"}
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span className="text-status-warn">
                            {kpis.warn} atenção
                          </span>
                          <span className="text-muted-foreground">·</span>
                          <span className="text-status-danger">
                            {kpis.fail} repr.
                          </span>
                        </span>
                      )}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="text-xs text-muted-foreground">
                    {plural(subjects.length, "disciplina cadastrada", "disciplinas cadastradas")} neste período
                  </CardContent>
                </Card>

                <Card
                  role={kpis.priorityGoal ? "button" : undefined}
                  tabIndex={kpis.priorityGoal ? 0 : undefined}
                  onClick={() => {
                    if (kpis.priorityGoal) {
                      setSelectedSubjectId(kpis.priorityGoal.subjectId);
                    }
                  }}
                  onKeyDown={(e) => {
                    if (kpis.priorityGoal && (e.key === "Enter" || e.key === " ")) {
                      e.preventDefault();
                      setSelectedSubjectId(kpis.priorityGoal.subjectId);
                    }
                  }}
                  className={`rounded-2xl border-highlight-border bg-highlight-surface text-highlight-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                    kpis.priorityGoal ? "cursor-pointer transition-opacity hover:opacity-95" : ""
                  }`}
                >
                  <CardHeader className="pb-1">
                    <CardDescription className="flex items-center gap-1.5 text-highlight-muted">
                      <TargetIcon className="size-3.5" aria-hidden="true" />
                      Meta prioritária (Simulador)
                    </CardDescription>
                    <CardTitle className="font-mono text-2xl text-highlight-accent tabular-nums">
                      {kpis.priorityGoal
                        ? `${kpis.priorityGoal.variableName} ≥ ${formatDecimal(kpis.priorityGoal.requiredScore)}`
                        : "Tudo em dia"}
                    </CardTitle>
                  </CardHeader>
                  <CardContent className="truncate text-xs text-highlight-muted">
                    {kpis.priorityGoal
                      ? kpis.priorityGoal.subjectName
                      : "Deixe 1 avaliação pendente para simular"}
                  </CardContent>
                </Card>
              </div>

              {section === "schedule" ? (
                <WeeklySchedule
                  subjects={subjects}
                  selectedSubjectId={selectedSubjectId}
                  onSelectSubject={(id) => setSelectedSubjectId(id)}
                />
              ) : (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h1 className="font-heading text-xl font-bold">
                        Disciplinas — {activeSemester.name}
                      </h1>
                      <p className="text-xs text-muted-foreground">
                        Clique em qualquer disciplina para registrar faltas,
                        editar fórmulas e simular metas.
                      </p>
                    </div>
                    <Button
                      type="button"
                      onClick={() => {
                        setEditingSubject(null);
                        setSubjectDialogOpen(true);
                      }}
                      className="cursor-pointer"
                    >
                      <PlusIcon data-icon="inline-start" aria-hidden="true" />
                      Nova disciplina
                    </Button>
                  </div>

                  {subjects.length === 0 ? (
                    <Card className="rounded-2xl border-dashed">
                      <CardContent className="flex flex-col items-center gap-3 py-10 text-center">
                        <p className="text-sm text-muted-foreground">
                          Este semestre ainda não tem disciplinas cadastradas.
                        </p>
                        <Button
                          type="button"
                          onClick={() => {
                            setEditingSubject(null);
                            setSubjectDialogOpen(true);
                          }}
                          className="cursor-pointer"
                        >
                          <PlusIcon data-icon="inline-start" aria-hidden="true" />
                          Adicionar primeira disciplina
                        </Button>
                      </CardContent>
                    </Card>
                  ) : (
                    <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
                      {subjects.map((sub) => (
                        <SubjectCard
                          key={sub.id}
                          subject={sub}
                          semester={activeSemester}
                          absences={absencesBySubject[sub.id] ?? []}
                          variables={variablesBySubject[sub.id] ?? []}
                          onSelect={() => setSelectedSubjectId(sub.id)}
                        />
                      ))}
                    </div>
                  )}

                  {subjects.length > 0 ? (
                    <WeeklySchedule
                      subjects={subjects}
                      selectedSubjectId={selectedSubjectId}
                      onSelectSubject={(id) => setSelectedSubjectId(id)}
                    />
                  ) : null}
                </>
              )}
            </>
          )}
        </main>
      </div>

      {/* Dialogs */}
      <SemesterDialog
        open={semesterDialogOpen}
        onOpenChange={setSemesterDialogOpen}
        semester={editingSemester}
      />

      {activeSemester ? (
        <>
          <HolidaysDialog
            open={holidaysDialogOpen}
            onOpenChange={setHolidaysDialogOpen}
            semester={activeSemester}
          />
          <SubjectDialog
            open={subjectDialogOpen}
            onOpenChange={setSubjectDialogOpen}
            semester={activeSemester}
            subject={editingSubject}
          />
        </>
      ) : null}

      <AlertDialog open={confirmDeleteSem} onOpenChange={setConfirmDeleteSem}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              Excluir semestre &ldquo;{activeSemester?.name}&rdquo;?
            </AlertDialogTitle>
            <AlertDialogDescription>
              Todas as disciplinas, faltas, feriados e avaliações deste semestre
              serão removidos permanentemente.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <AlertDialogAction onClick={handleDeleteSemester}>
              Excluir semestre
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}

export default function AppPage() {
  return (
    <QuorumProvider>
      <QuorumWorkspace />
    </QuorumProvider>
  );
}
