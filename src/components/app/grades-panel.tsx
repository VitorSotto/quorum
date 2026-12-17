"use client";

import * as React from "react";
import { CheckIcon, PencilIcon, PlusIcon, RotateCcwIcon, Trash2Icon } from "lucide-react";
import { toast } from "sonner";
import { calculateGrades } from "@/core/grades";
import type { GradeVariable, GradingMode, Subject } from "@/core/types";
import { useQuorum } from "@/hooks/use-quorum";
import { GRADING_MODE_LABELS, createId, formatDecimal, plural } from "@/lib/format";
import { FormulaEditor } from "@/components/app/formula-editor";
import { SimulatorCard } from "@/components/app/simulator-card";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import {
  Select,
  SelectContent,
  SelectGroup,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

interface GradesPanelProps {
  subject: Subject;
  variables: GradeVariable[];
}

export function GradesPanel({ subject, variables }: GradesPanelProps) {
  const { saveSubject, saveGradeVariable, deleteGradeVariable } = useQuorum();
  const gradeRes = calculateGrades(subject, variables);
  const showWeights = subject.gradingMode === "guided_weighted";

  const formCardRef = React.useRef<HTMLDivElement | null>(null);
  const [editingId, setEditingId] = React.useState<string | null>(null);
  const [varName, setVarName] = React.useState("");
  const [varLabel, setVarLabel] = React.useState("");
  const [maxGrade, setMaxGrade] = React.useState("10");
  const [weight, setWeight] = React.useState("1");
  const [isPending, setIsPending] = React.useState(true);
  const [score, setScore] = React.useState("");
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // Inline quick-score drafts keyed by variable id
  const [quickScores, setQuickScores] = React.useState<Record<string, string>>(
    {},
  );

  React.useEffect(() => {
    setEditingId(null);
    setVarName("");
    setVarLabel("");
    setMaxGrade("10");
    setWeight("1");
    setIsPending(true);
    setScore("");
    setErrorMsg(null);
  }, [subject.id]);

  React.useEffect(() => {
    const next: Record<string, string> = {};
    for (const v of variables) {
      next[v.id] = v.score === null ? "" : String(v.score);
    }
    setQuickScores(next);
  }, [variables]);

  const handleModeChange = async (mode: GradingMode) => {
    const res = await saveSubject({
      ...subject,
      gradingMode: mode,
      updatedAt: new Date().toISOString(),
    });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success("Modo de cálculo atualizado.");
  };

  const handleQuickSaveScore = async (v: GradeVariable) => {
    const raw = (quickScores[v.id] ?? "").trim();
    const nextScore = raw === "" ? null : Number(raw.replace(",", "."));
    if (nextScore !== null && !Number.isFinite(nextScore)) {
      toast.error("Informe um valor numérico válido (use ponto ou vírgula).");
      return;
    }
    const res = await saveGradeVariable({ ...v, score: nextScore });
    if (!res.ok) {
      toast.error(res.error.message);
      return;
    }
    toast.success(
      nextScore === null
        ? `${v.name} marcada como pendente.`
        : `Nota de ${v.name} atualizada para ${formatDecimal(nextScore)}.`,
    );
  };

  const handleSubmitVar = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);
    const existing = editingId
      ? variables.find((v) => v.id === editingId)
      : undefined;

    const parsedScore = isPending
      ? null
      : score.trim() === ""
        ? NaN
        : Number(score.replace(",", "."));

    const nextSortOrder =
      existing?.sortOrder ??
      Math.max(-1, ...variables.map((v) => v.sortOrder)) + 1;

    const payload: GradeVariable = {
      id: editingId ?? createId("var"),
      subjectId: subject.id,
      name: varName.trim(),
      label: varLabel.trim() || varName.trim(),
      maxGrade: Number(maxGrade.replace(",", ".")),
      weight: Number(weight.replace(",", ".")),
      score: parsedScore,
      sortOrder: nextSortOrder,
    };

    const res = await saveGradeVariable(payload);
    if (!res.ok) {
      setErrorMsg(res.error.message);
      return;
    }
    toast.success(
      editingId
        ? `Avaliação "${payload.name}" atualizada.`
        : `Avaliação "${payload.name}" adicionada.`,
    );
    setEditingId(null);
    setVarName("");
    setVarLabel("");
    setMaxGrade("10");
    setWeight("1");
    setIsPending(true);
    setScore("");
  };

  const handleEditVar = (v: GradeVariable) => {
    setEditingId(v.id);
    setVarName(v.name);
    setVarLabel(v.label);
    setMaxGrade(String(v.maxGrade));
    setWeight(String(v.weight));
    setIsPending(v.score === null);
    setScore(v.score === null ? "" : String(v.score));
    setErrorMsg(null);
    formCardRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
  };

  const resetVarForm = React.useCallback(() => {
    setEditingId(null);
    setVarName("");
    setVarLabel("");
    setMaxGrade("10");
    setWeight("1");
    setIsPending(true);
    setScore("");
    setErrorMsg(null);
  }, []);

  const handleDeleteVar = async (id: string) => {
    await deleteGradeVariable(id);
    if (editingId === id) resetVarForm();
    toast.success("Avaliação removida.");
  };

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-0.5">
          <span className="text-xs font-medium text-muted-foreground">
            Modo de cálculo da disciplina
          </span>
          <Select
            value={subject.gradingMode}
            items={GRADING_MODE_LABELS}
            onValueChange={(val) => {
              if (val) void handleModeChange(val as GradingMode);
            }}
          >
            <SelectTrigger className="w-full sm:w-80">
              <SelectValue>
                {GRADING_MODE_LABELS[subject.gradingMode]}
              </SelectValue>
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
        </div>

        <Badge variant="outline" className="w-fit font-mono tabular-nums">
          Média mínima de aprovação: {formatDecimal(subject.passingGrade)}
        </Badge>
      </div>

      {gradeRes.ok ? (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
          <Card className="rounded-2xl">
            <CardHeader className="pb-1">
              <CardDescription>Nota atual (garantida)</CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {formatDecimal(gradeRes.value.currentScore)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {gradeRes.value.pendingCount > 0
                ? "Considerando pendentes = 0"
                : "Todas as notas lançadas"}
            </CardContent>
          </Card>

          <Card className="rounded-2xl">
            <CardHeader className="pb-1">
              <CardDescription>Potencial máximo</CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {formatDecimal(gradeRes.value.maxPotentialScore)}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              Considerando pendentes com nota máxima
            </CardContent>
          </Card>

          <Card className="col-span-2 rounded-2xl sm:col-span-1">
            <CardHeader className="pb-1">
              <CardDescription>
                {gradeRes.value.partialLaunchedAvg !== null
                  ? "Média parcial (lançadas)"
                  : "Avaliações"}
              </CardDescription>
              <CardTitle className="font-mono text-2xl tabular-nums">
                {gradeRes.value.partialLaunchedAvg !== null
                  ? formatDecimal(gradeRes.value.partialLaunchedAvg)
                  : `${gradeRes.value.launchedCount}/${gradeRes.value.launchedCount + gradeRes.value.pendingCount}`}
              </CardTitle>
            </CardHeader>
            <CardContent className="text-xs text-muted-foreground">
              {plural(gradeRes.value.pendingCount, "pendente", "pendentes")} ·
              status:{" "}
              <strong className="text-foreground">
                {gradeRes.value.status === "aprovado"
                  ? "Aprovado"
                  : gradeRes.value.status === "reprovado"
                    ? "Abaixo da média"
                    : "Em andamento"}
              </strong>
            </CardContent>
          </Card>
        </div>
      ) : subject.gradingMode === "formula" && !(subject.formula ?? "").trim() ? (
        <Alert>
          <AlertDescription>
            Defina a fórmula no editor abaixo para calcular a média desta
            disciplina.
          </AlertDescription>
        </Alert>
      ) : (
        <Alert>
          <AlertDescription>{gradeRes.error.message}</AlertDescription>
        </Alert>
      )}

      <SimulatorCard subject={subject} variables={variables} />

      {subject.gradingMode === "formula" ? (
        <FormulaEditor subject={subject} variables={variables} />
      ) : null}

      <Card className="rounded-2xl">
        <CardHeader>
          <CardTitle className="text-base">Avaliações cadastradas</CardTitle>
          <CardDescription>
            Edite a nota diretamente na linha ou deixe em branco para manter
            como pendente no simulador.
          </CardDescription>
        </CardHeader>
        <CardContent>
          {variables.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              Nenhuma avaliação cadastrada nesta disciplina.
            </p>
          ) : (
            <div className="overflow-x-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Código</TableHead>
                    <TableHead>Descrição</TableHead>
                    {showWeights ? <TableHead>Peso</TableHead> : null}
                    <TableHead>Nota rápida (Máx.)</TableHead>
                    <TableHead>Status</TableHead>
                    <TableHead className="text-right">Ações</TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {variables.map((v) => {
                    const draftVal = quickScores[v.id] ?? "";
                    const currentStr = v.score === null ? "" : String(v.score);
                    const isQuickDirty = draftVal.trim() !== currentStr;

                    return (
                      <TableRow key={v.id}>
                        <TableCell className="font-mono font-semibold">
                          {v.name}
                        </TableCell>
                        <TableCell className="text-sm">{v.label}</TableCell>
                        {showWeights ? (
                          <TableCell className="font-mono text-xs tabular-nums">
                            {v.weight}
                          </TableCell>
                        ) : null}
                        <TableCell>
                          <div className="flex items-center gap-1.5">
                            <Input
                              type="text"
                              inputMode="decimal"
                              value={draftVal}
                              onChange={(e) =>
                                setQuickScores((prev) => ({
                                  ...prev,
                                  [v.id]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === "Enter" && isQuickDirty) {
                                  e.preventDefault();
                                  void handleQuickSaveScore(v);
                                }
                              }}
                              placeholder="Pendente"
                              aria-label={`Nota de ${v.name}`}
                              className="h-7 w-24 font-mono text-xs tabular-nums"
                            />
                            <span className="font-mono text-xs text-muted-foreground tabular-nums">
                              / {formatDecimal(v.maxGrade)}
                            </span>
                            {isQuickDirty ? (
                              <Button
                                type="button"
                                size="icon-xs"
                                onClick={() => void handleQuickSaveScore(v)}
                                aria-label={`Salvar nota de ${v.name}`}
                                className="cursor-pointer"
                              >
                                <CheckIcon aria-hidden="true" />
                              </Button>
                            ) : v.score !== null ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="icon-xs"
                                onClick={async () => {
                                  const res = await saveGradeVariable({
                                    ...v,
                                    score: null,
                                  });
                                  if (res.ok) {
                                    toast.success(
                                      `${v.name} marcada como pendente.`,
                                    );
                                  }
                                }}
                                aria-label={`Marcar ${v.name} como pendente`}
                                title="Marcar como pendente"
                                className="cursor-pointer text-muted-foreground"
                              >
                                <RotateCcwIcon aria-hidden="true" />
                              </Button>
                            ) : null}
                          </div>
                        </TableCell>
                        <TableCell>
                          <Badge
                            variant={v.score !== null ? "secondary" : "outline"}
                          >
                            {v.score !== null ? "Lançada" : "Pendente"}
                          </Badge>
                        </TableCell>
                        <TableCell className="text-right">
                          <div className="inline-flex items-center gap-1">
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleEditVar(v)}
                              aria-label={`Editar ${v.name}`}
                              className="cursor-pointer"
                            >
                              <PencilIcon aria-hidden="true" />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="icon-sm"
                              onClick={() => handleDeleteVar(v.id)}
                              aria-label={`Excluir ${v.name}`}
                              className="cursor-pointer text-muted-foreground hover:text-destructive"
                            >
                              <Trash2Icon aria-hidden="true" />
                            </Button>
                          </div>
                        </TableCell>
                      </TableRow>
                    );
                  })}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Card ref={formCardRef} className="rounded-2xl">
        <CardHeader>
          <CardTitle className="flex items-center gap-2 text-base">
            <PlusIcon className="size-4 text-primary" aria-hidden="true" />
            {editingId ? "Editar avaliação" : "Adicionar variável de avaliação"}
          </CardTitle>
          <CardDescription>
            Cadastre códigos curtos (ex.: P1, P2, SUB, L1, BONUS) para usar nas
            médias ou na fórmula livre.
          </CardDescription>
        </CardHeader>

        <CardContent className="flex flex-col gap-3">
          {errorMsg ? (
            <Alert variant="destructive">
              <AlertDescription>{errorMsg}</AlertDescription>
            </Alert>
          ) : null}

          <form onSubmit={handleSubmitVar} className="flex flex-col gap-3">
            <FieldGroup>
              <div
                className={`grid grid-cols-2 gap-3 ${
                  showWeights ? "sm:grid-cols-4" : "sm:grid-cols-3"
                }`}
              >
                <Field>
                  <FieldLabel htmlFor="var-name">Código (ID)</FieldLabel>
                  <Input
                    id="var-name"
                    value={varName}
                    onChange={(e) => setVarName(e.target.value)}
                    placeholder="P1"
                    className="font-mono"
                    required
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="var-label">Descrição</FieldLabel>
                  <Input
                    id="var-label"
                    value={varLabel}
                    onChange={(e) => setVarLabel(e.target.value)}
                    placeholder="Prova 1"
                  />
                </Field>
                <Field>
                  <FieldLabel htmlFor="var-max">Nota máx.</FieldLabel>
                  <Input
                    id="var-max"
                    type="text"
                    inputMode="decimal"
                    value={maxGrade}
                    onChange={(e) => setMaxGrade(e.target.value)}
                    className="font-mono"
                    required
                  />
                </Field>
                {showWeights ? (
                  <Field>
                    <FieldLabel htmlFor="var-weight">Peso</FieldLabel>
                    <Input
                      id="var-weight"
                      type="text"
                      inputMode="decimal"
                      value={weight}
                      onChange={(e) => setWeight(e.target.value)}
                      className="font-mono"
                      required
                    />
                  </Field>
                ) : null}
              </div>

              <div className="flex flex-wrap items-end justify-between gap-3">
                <div className="flex items-center gap-4">
                  <div className="flex items-center gap-2">
                    <Switch
                      id="var-pending"
                      checked={isPending}
                      onCheckedChange={setIsPending}
                    />
                    <FieldLabel htmlFor="var-pending">
                      Nota pendente
                    </FieldLabel>
                  </div>

                  {!isPending ? (
                    <div className="w-32">
                      <Input
                        type="text"
                        inputMode="decimal"
                        value={score}
                        onChange={(e) => setScore(e.target.value)}
                        placeholder="Ex.: 7,5"
                        className="font-mono"
                        aria-label="Nota obtida"
                        required
                      />
                    </div>
                  ) : null}
                </div>

                <div className="flex items-center gap-2">
                  {editingId ? (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={resetVarForm}
                    >
                      Cancelar
                    </Button>
                  ) : null}
                  <Button type="submit" className="cursor-pointer">
                    {editingId ? "Salvar avaliação" : "Adicionar avaliação"}
                  </Button>
                </div>
              </div>
            </FieldGroup>
          </form>
        </CardContent>
      </Card>
    </div>
  );
}
