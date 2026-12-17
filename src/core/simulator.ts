import { evaluateAst } from "./formula";
import { resolveSubjectAst } from "./grades";
import {
  EPSILON,
  type GradeVariable,
  type Result,
  type Subject,
  err,
  ok,
} from "./types";

const GRID_STEPS = 200;
const BINARY_SEARCH_ITERS = 40;

export type GoalSimulationResult =
  | {
      status: "ja_aprovado";
      variableName: string;
      variableLabel: string;
      requiredScore: 0;
      maxGrade: number;
      scoreAtZero: number;
    }
  | {
      status: "alcancavel";
      variableName: string;
      variableLabel: string;
      requiredScore: number;
      maxGrade: number;
    }
  | {
      status: "impossivel";
      variableName: string;
      variableLabel: string;
      maxGrade: number;
      maxAchievableScore: number;
    }
  | {
      status: "sem_pendentes" | "multiplas_pendentes";
      pendingVariables: string[];
    };

export type MultiGoalUniformResult =
  | {
      status: "ja_aprovado";
      pendingVariables: string[];
      scoreAtZero: number;
    }
  | {
      status: "alcancavel";
      pendingVariables: string[];
      requiredScore: number;
      maxGrade: number;
    }
  | {
      status: "impossivel";
      pendingVariables: string[];
      maxAchievableScore: number;
    }
  | {
      status: "sem_pendentes";
      pendingVariables: [];
    };

function ceilTo2Decimals(value: number, maxGrade: number): number {
  const rounded = Math.ceil((value - EPSILON) * 100) / 100;
  return Math.min(maxGrade, Math.max(0, Number(rounded.toFixed(2))));
}

type ThresholdOutcome =
  | { status: "ja_aprovado"; scoreAtZero: number }
  | { status: "alcancavel"; requiredScore: number }
  | { status: "impossivel"; maxAchievableScore: number };

function solveThreshold(
  evalAt: (x: number) => Result<number>,
  maxBound: number,
  passingGrade: number,
): Result<ThresholdOutcome> {
  const atZero = evalAt(0);
  if (!atZero.ok) return atZero;
  if (atZero.value >= passingGrade - EPSILON) {
    return ok({ status: "ja_aprovado", scoreAtZero: atZero.value });
  }

  let prevX = 0;
  let maxAchievableScore = atZero.value;
  let bracket: [number, number] | null = null;

  for (let i = 1; i <= GRID_STEPS; i++) {
    const curX = (maxBound * i) / GRID_STEPS;
    const res = evalAt(curX);
    if (!res.ok) return res;
    if (res.value > maxAchievableScore) {
      maxAchievableScore = res.value;
    }
    if (res.value >= passingGrade - EPSILON) {
      bracket = [prevX, curX];
      break;
    }
    prevX = curX;
  }

  if (!bracket) {
    return ok({ status: "impossivel", maxAchievableScore });
  }

  let [lo, hi] = bracket;
  for (let iter = 0; iter < BINARY_SEARCH_ITERS; iter++) {
    const mid = (lo + hi) / 2;
    const res = evalAt(mid);
    if (!res.ok) return res;
    if (res.value >= passingGrade - EPSILON) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  let requiredScore = ceilTo2Decimals(hi, maxBound);
  const verify = evalAt(requiredScore);
  if (!verify.ok) return verify;
  if (verify.value < passingGrade - EPSILON) {
    const bumped = Math.min(
      maxBound,
      Number((requiredScore + 0.01).toFixed(2)),
    );
    const verifyBumped = evalAt(bumped);
    if (!verifyBumped.ok) return verifyBumped;
    if (verifyBumped.value >= passingGrade - EPSILON) {
      requiredScore = bumped;
    } else {
      return ok({ status: "impossivel", maxAchievableScore });
    }
  }

  return ok({ status: "alcancavel", requiredScore });
}

export function simulateGoal(
  subject: Subject,
  variables: GradeVariable[],
): Result<GoalSimulationResult> {
  const resolved = resolveSubjectAst(subject, variables);
  if (!resolved.ok) return resolved;

  const { ast, referencedVariables } = resolved.value;
  const knownLower = new Set(variables.map((v) => v.name.toLowerCase()));
  for (const refName of referencedVariables) {
    if (!knownLower.has(refName.toLowerCase())) {
      return err(
        "UNKNOWN_VARIABLE",
        `Variável não cadastrada na disciplina: "${refName}".`,
      );
    }
  }

  const referencedLower = new Set(
    referencedVariables.map((name) => name.toLowerCase()),
  );

  const relevantVars = variables.filter((v) =>
    referencedLower.has(v.name.toLowerCase()),
  );
  const pendingVars = relevantVars.filter((v) => v.score === null);

  if (pendingVars.length === 0) {
    return ok({ status: "sem_pendentes", pendingVariables: [] });
  }
  if (pendingVars.length > 1) {
    return ok({
      status: "multiplas_pendentes",
      pendingVariables: pendingVars.map((v) => v.name),
    });
  }

  const target = pendingVars[0];
  const baseEnv: Record<string, number> = Object.create(null);
  for (const v of variables) {
    if (v.id !== target.id) {
      baseEnv[v.name] = v.score ?? 0;
    }
  }

  const evalAt = (x: number): Result<number> => {
    const env: Record<string, number> = Object.assign(Object.create(null), baseEnv);
    env[target.name] = x;
    return evaluateAst(ast, env);
  };

  const solved = solveThreshold(evalAt, target.maxGrade, subject.passingGrade);
  if (!solved.ok) return solved;

  if (solved.value.status === "ja_aprovado") {
    return ok({
      status: "ja_aprovado",
      variableName: target.name,
      variableLabel: target.label,
      requiredScore: 0,
      maxGrade: target.maxGrade,
      scoreAtZero: solved.value.scoreAtZero,
    });
  }
  if (solved.value.status === "impossivel") {
    return ok({
      status: "impossivel",
      variableName: target.name,
      variableLabel: target.label,
      maxGrade: target.maxGrade,
      maxAchievableScore: solved.value.maxAchievableScore,
    });
  }
  return ok({
    status: "alcancavel",
    variableName: target.name,
    variableLabel: target.label,
    requiredScore: solved.value.requiredScore,
    maxGrade: target.maxGrade,
  });
}

export function simulateMultiGoalUniform(
  subject: Subject,
  variables: GradeVariable[],
): Result<MultiGoalUniformResult> {
  const resolved = resolveSubjectAst(subject, variables);
  if (!resolved.ok) return resolved;

  const { ast, referencedVariables } = resolved.value;
  const knownLower = new Set(variables.map((v) => v.name.toLowerCase()));
  for (const refName of referencedVariables) {
    if (!knownLower.has(refName.toLowerCase())) {
      return err(
        "UNKNOWN_VARIABLE",
        `Variável não cadastrada na disciplina: "${refName}".`,
      );
    }
  }

  const referencedLower = new Set(
    referencedVariables.map((name) => name.toLowerCase()),
  );
  const pendingVars = variables.filter(
    (v) => referencedLower.has(v.name.toLowerCase()) && v.score === null,
  );
  if (pendingVars.length === 0) {
    return ok({ status: "sem_pendentes", pendingVariables: [] });
  }

  const pendingIds = new Set(pendingVars.map((v) => v.id));
  const baseEnv: Record<string, number> = Object.create(null);
  for (const v of variables) {
    if (!pendingIds.has(v.id)) {
      baseEnv[v.name] = v.score ?? 0;
    }
  }

  const maxBound = Math.max(...pendingVars.map((v) => v.maxGrade));
  const evalAt = (x: number): Result<number> => {
    const env: Record<string, number> = Object.assign(Object.create(null), baseEnv);
    for (const v of pendingVars) {
      env[v.name] = Math.min(x, v.maxGrade);
    }
    return evaluateAst(ast, env);
  };

  const solved = solveThreshold(evalAt, maxBound, subject.passingGrade);
  if (!solved.ok) return solved;

  const names = pendingVars.map((v) => v.name);
  if (solved.value.status === "ja_aprovado") {
    return ok({
      status: "ja_aprovado",
      pendingVariables: names,
      scoreAtZero: solved.value.scoreAtZero,
    });
  }
  if (solved.value.status === "impossivel") {
    return ok({
      status: "impossivel",
      pendingVariables: names,
      maxAchievableScore: solved.value.maxAchievableScore,
    });
  }
  return ok({
    status: "alcancavel",
    pendingVariables: names,
    requiredScore: solved.value.requiredScore,
    maxGrade: maxBound,
  });
}

export function simulateGoalWithHypotheticals(
  subject: Subject,
  variables: GradeVariable[],
  targetVariableName: string,
  hypotheticalScores: Record<string, number>,
): Result<GoalSimulationResult> {
  const targetLower = targetVariableName.trim().toLowerCase();
  const targetVar = variables.find((v) => v.name.toLowerCase() === targetLower);
  if (!targetVar) {
    return err(
      "UNKNOWN_VARIABLE",
      `Variável alvo não encontrada: "${targetVariableName}".`,
    );
  }

  const hypMap = new Map<string, number>();
  for (const [key, val] of Object.entries(hypotheticalScores)) {
    hypMap.set(key.toLowerCase(), val);
  }

  const patched: GradeVariable[] = [];
  for (const v of variables) {
    if (v.id === targetVar.id) {
      patched.push({ ...v, score: null });
      continue;
    }
    if (v.score !== null) {
      patched.push(v);
      continue;
    }
    const hyp = hypMap.get(v.name.toLowerCase()) ?? 0;
    if (!Number.isFinite(hyp) || hyp < 0 || hyp > v.maxGrade) {
      return err(
        "INVALID_GRADE_VALUE",
        `Nota hipotética de "${v.name}" deve estar entre 0 e ${v.maxGrade}.`,
        { field: v.name },
      );
    }
    patched.push({ ...v, score: hyp });
  }

  return simulateGoal(subject, patched);
}
