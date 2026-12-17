import {
  type FormulaAst,
  evaluateAst,
  extractFormulaVariables,
  parseFormula,
} from "./formula";
import {
  EPSILON,
  type GradeVariable,
  type Result,
  type Subject,
  err,
  ok,
} from "./types";

export interface GradeSummary {
  currentScore: number;
  maxPotentialScore: number;
  partialLaunchedAvg: number | null;
  launchedCount: number;
  pendingCount: number;
  passingGrade: number;
  status: "aprovado" | "em_andamento" | "reprovado";
  referencedVariables: string[];
}

export function buildGuidedAst(
  mode: "guided_arithmetic" | "guided_weighted",
  variables: GradeVariable[],
): Result<FormulaAst> {
  if (variables.length === 0) {
    return err(
      "NO_GRADE_VARIABLES",
      "Cadastre ao menos uma avaliação para calcular a nota.",
    );
  }

  if (mode === "guided_arithmetic") {
    return ok({
      type: "call",
      name: "avg",
      args: variables.map((v) => ({
        type: "variable",
        name: v.name,
        position: 0,
      })),
      position: 0,
    });
  }

  const totalWeight = variables.reduce((sum, v) => sum + v.weight, 0);
  if (totalWeight <= EPSILON) {
    return err(
      "ZERO_TOTAL_WEIGHT",
      "A soma dos pesos na média ponderada deve ser maior que zero.",
    );
  }

  let numerator: FormulaAst | null = null;
  for (const v of variables) {
    const weightedTerm: FormulaAst = {
      type: "binary",
      op: "*",
      left: { type: "number", value: v.weight, position: 0 },
      right: { type: "variable", name: v.name, position: 0 },
      position: 0,
    };
    numerator = numerator
      ? {
          type: "binary",
          op: "+",
          left: numerator,
          right: weightedTerm,
          position: 0,
        }
      : weightedTerm;
  }

  return ok({
    type: "binary",
    op: "/",
    left: numerator!,
    right: { type: "number", value: totalWeight, position: 0 },
    position: 0,
  });
}

export function resolveSubjectAst(
  subject: Subject,
  variables: GradeVariable[],
): Result<{ ast: FormulaAst; referencedVariables: string[] }> {
  if (subject.gradingMode === "formula") {
    const parsed = parseFormula(subject.formula ?? "");
    if (!parsed.ok) return parsed;
    return ok({
      ast: parsed.value,
      referencedVariables: extractFormulaVariables(parsed.value),
    });
  }

  const astRes = buildGuidedAst(subject.gradingMode, variables);
  if (!astRes.ok) return astRes;
  return ok({
    ast: astRes.value,
    referencedVariables: variables.map((v) => v.name),
  });
}

export function calculateGrades(
  subject: Subject,
  variables: GradeVariable[],
): Result<GradeSummary> {
  const resolved = resolveSubjectAst(subject, variables);
  if (!resolved.ok) return resolved;

  const { ast, referencedVariables } = resolved.value;
  const referencedLower = new Set(
    referencedVariables.map((name) => name.toLowerCase()),
  );

  const currentEnv: Record<string, number> = Object.create(null);
  const maxEnv: Record<string, number> = Object.create(null);
  for (const v of variables) {
    currentEnv[v.name] = v.score ?? 0;
    maxEnv[v.name] = v.score ?? v.maxGrade;
  }

  const currentRes = evaluateAst(ast, currentEnv);
  if (!currentRes.ok) return currentRes;
  const maxRes = evaluateAst(ast, maxEnv);
  if (!maxRes.ok) return maxRes;

  const relevantVars = variables.filter((v) =>
    referencedLower.has(v.name.toLowerCase()),
  );
  const launchedVars = relevantVars.filter((v) => v.score !== null);
  const pendingCount = relevantVars.length - launchedVars.length;

  let partialLaunchedAvg: number | null = null;
  if (subject.gradingMode !== "formula" && launchedVars.length > 0) {
    if (subject.gradingMode === "guided_arithmetic") {
      partialLaunchedAvg =
        launchedVars.reduce((sum, v) => sum + (v.score ?? 0), 0) /
        launchedVars.length;
    } else {
      const launchedWeight = launchedVars.reduce((sum, v) => sum + v.weight, 0);
      if (launchedWeight > EPSILON) {
        partialLaunchedAvg =
          launchedVars.reduce((sum, v) => sum + (v.score ?? 0) * v.weight, 0) /
          launchedWeight;
      }
    }
  }

  const currentScore = currentRes.value;
  const maxPotentialScore = maxRes.value;

  let status: GradeSummary["status"];
  if (currentScore >= subject.passingGrade - EPSILON) {
    status = "aprovado";
  } else if (
    pendingCount === 0 ||
    maxPotentialScore < subject.passingGrade - EPSILON
  ) {
    status = "reprovado";
  } else {
    status = "em_andamento";
  }

  return ok({
    currentScore,
    maxPotentialScore,
    partialLaunchedAvg,
    launchedCount: launchedVars.length,
    pendingCount,
    passingGrade: subject.passingGrade,
    status,
    referencedVariables,
  });
}
