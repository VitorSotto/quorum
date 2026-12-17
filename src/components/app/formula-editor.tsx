"use client";

import * as React from "react";
import {
  CheckCircle2Icon,
  Code2Icon,
  InfoIcon,
  ShieldCheckIcon,
  SparklesIcon,
  XCircleIcon,
} from "lucide-react";
import { toast } from "sonner";
import { evaluateAst, parseFormula } from "@/core/formula";
import type { GradeVariable, Subject } from "@/core/types";
import { useQuorum } from "@/hooks/use-quorum";
import { formatDecimal } from "@/lib/format";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Input } from "@/components/ui/input";

interface FormulaEditorProps {
  subject: Subject;
  variables: GradeVariable[];
}

const FUNCTION_SNIPPETS = [
  { label: "avg(a, b)", snippet: "avg(, )", cursorOffset: 4 },
  { label: "min(a, b)", snippet: "min(, )", cursorOffset: 4 },
  { label: "max(a, b)", snippet: "max(, )", cursorOffset: 4 },
  { label: "clamp(x, 0, 10)", snippet: "clamp(, 0, 10)", cursorOffset: 6 },
];

export function FormulaEditor({ subject, variables }: FormulaEditorProps) {
  const { saveSubject } = useQuorum();
  const [draft, setDraft] = React.useState(subject.formula ?? "");
  const [saving, setSaving] = React.useState(false);
  const inputRef = React.useRef<HTMLInputElement | null>(null);

  React.useEffect(() => {
    setDraft(subject.formula ?? "");
  }, [subject.id, subject.formula]);

  const isEmpty = draft.trim() === "";

  const liveCheck = React.useMemo(() => {
    if (isEmpty) return null;
    const parsed = parseFormula(draft);
    if (!parsed.ok) return parsed;
    const env: Record<string, number> = Object.create(null);
    for (const v of variables) env[v.name] = v.score ?? 0;
    return evaluateAst(parsed.value, env);
  }, [draft, isEmpty, variables]);

  const isDirty = draft.trim() !== (subject.formula ?? "").trim();

  const insertAtCursor = (snippet: string, cursorOffset?: number) => {
    const el = inputRef.current;
    if (!el) {
      setDraft((prev) => (prev.trim() ? `${prev.trim()} ${snippet}` : snippet));
      return;
    }
    const start = el.selectionStart ?? draft.length;
    const end = el.selectionEnd ?? draft.length;
    const next = draft.slice(0, start) + snippet + draft.slice(end);
    setDraft(next);
    const caretPos = start + (cursorOffset ?? snippet.length);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(caretPos, caretPos);
    });
  };

  const handleSuggestFormula = () => {
    if (variables.length === 0) return;
    const names = variables.map((v) => v.name).join(", ");
    setDraft(variables.length === 1 ? names : `avg(${names})`);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!liveCheck || !liveCheck.ok) {
      toast.error(
        liveCheck && !liveCheck.ok
          ? liveCheck.error.message
          : "Digite uma fórmula válida antes de salvar.",
      );
      return;
    }
    setSaving(true);
    try {
      const res = await saveSubject({
        ...subject,
        gradingMode: "formula",
        formula: draft.trim(),
        updatedAt: new Date().toISOString(),
      });
      if (!res.ok) {
        toast.error(res.error.message);
        return;
      }
      toast.success("Fórmula salva e aplicada.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Card className="rounded-2xl">
      <CardHeader>
        <CardTitle className="flex items-center gap-2 text-base">
          <Code2Icon className="size-4 text-primary" aria-hidden="true" />
          Editor de Fórmula Livre
        </CardTitle>
        <CardDescription>
          Parser Recursive Descent próprio (sem eval). Suporta +, -, *, /, ( ),
          avg, min, max e clamp.
        </CardDescription>
        <CardAction>
          <Badge variant="outline" className="gap-1 font-mono text-[11px]">
            <ShieldCheckIcon className="size-3 text-primary" aria-hidden="true" />
            AST Segura
          </Badge>
        </CardAction>
      </CardHeader>

      <CardContent className="flex flex-col gap-3">
        <form onSubmit={handleSave} className="flex flex-col gap-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <Input
              ref={inputRef}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)"
              className="font-mono text-sm"
              aria-label="Expressão matemática da nota"
              aria-invalid={liveCheck !== null && !liveCheck.ok}
            />
            <Button
              type="submit"
              disabled={saving || !isDirty || !liveCheck || !liveCheck.ok}
              className="cursor-pointer shrink-0"
            >
              Salvar fórmula
            </Button>
          </div>
        </form>

        {isEmpty ? (
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border bg-muted/40 px-3 py-2 text-xs text-muted-foreground">
            <span className="flex items-center gap-1.5">
              <InfoIcon className="size-3.5 text-primary" aria-hidden="true" />
              Digite a fórmula do plano de ensino acima ou clique nas variáveis abaixo.
            </span>
            {variables.length > 0 ? (
              <Button
                type="button"
                variant="outline"
                size="xs"
                onClick={handleSuggestFormula}
                className="cursor-pointer"
              >
                <SparklesIcon data-icon="inline-start" aria-hidden="true" />
                Sugerir média das variáveis
              </Button>
            ) : null}
          </div>
        ) : liveCheck?.ok ? (
          <div className="flex items-center justify-between gap-2 rounded-xl border border-status-safe-border bg-status-safe-surface px-3 py-2 text-xs text-status-safe">
            <span className="flex items-center gap-1.5 font-medium">
              <CheckCircle2Icon className="size-3.5" aria-hidden="true" />
              Expressão válida
            </span>
            <span className="font-mono font-semibold tabular-nums">
              Prévia atual: {formatDecimal(liveCheck.value)}
            </span>
          </div>
        ) : liveCheck ? (
          <Alert variant="destructive">
            <XCircleIcon className="size-4" aria-hidden="true" />
            <AlertDescription className="text-xs">
              {liveCheck.error.message}
              {liveCheck.error.position !== undefined ? (
                <span className="ml-1 font-mono">
                  (pos {liveCheck.error.position})
                </span>
              ) : null}
            </AlertDescription>
          </Alert>
        ) : null}

        <div className="flex flex-col gap-2">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Variáveis:
            </span>
            {variables.length === 0 ? (
              <span className="text-xs text-muted-foreground">
                Cadastre avaliações abaixo para inserir aqui
              </span>
            ) : (
              variables.map((v) => (
                <Button
                  key={v.id}
                  type="button"
                  variant="secondary"
                  size="xs"
                  onClick={() => insertAtCursor(v.name)}
                  className="cursor-pointer font-mono"
                >
                  {v.name}
                </Button>
              ))
            )}
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs font-medium text-muted-foreground">
              Funções:
            </span>
            {FUNCTION_SNIPPETS.map((fn) => (
              <Button
                key={fn.label}
                type="button"
                variant="outline"
                size="xs"
                onClick={() => insertAtCursor(fn.snippet, fn.cursorOffset)}
                className="cursor-pointer font-mono"
              >
                {fn.label}
              </Button>
            ))}
          </div>
        </div>
      </CardContent>
    </Card>
  );
}
