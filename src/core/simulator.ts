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

function ceilTo2Decimals(value: number, maxGrade: number): number {
  const rounded = Math.ceil((value - EPSILON) * 100) / 100;
  return Math.min(maxGrade, Math.max(0, Number(rounded.toFixed(2))));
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

  const atZero = evalAt(0);
  if (!atZero.ok) return atZero;
  if (atZero.value >= subject.passingGrade - EPSILON) {
    return ok({
      status: "ja_aprovado",
      variableName: target.name,
      variableLabel: target.label,
      requiredScore: 0,
      maxGrade: target.maxGrade,
      scoreAtZero: atZero.value,
    });
  }

  // Uniform grid scan to locate the first reachable bracket [a, b]
  let prevX = 0;
  let maxAchievableScore = atZero.value;
  let bracket: [number, number] | null = null;

  for (let i = 1; i <= GRID_STEPS; i++) {
    const curX = (target.maxGrade * i) / GRID_STEPS;
    const res = evalAt(curX);
    if (!res.ok) return res;
    if (res.value > maxAchievableScore) {
      maxAchievableScore = res.value;
    }
    if (res.value >= subject.passingGrade - EPSILON) {
      bracket = [prevX, curX];
      break;
    }
    prevX = curX;
  }

  if (!bracket) {
    return ok({
      status: "impossivel",
      variableName: target.name,
      variableLabel: target.label,
      maxGrade: target.maxGrade,
      maxAchievableScore,
    });
  }

  // Refine minimum x in [lo, hi] via binary search
  let [lo, hi] = bracket;
  for (let iter = 0; iter < BINARY_SEARCH_ITERS; iter++) {
    const mid = (lo + hi) / 2;
    const res = evalAt(mid);
    if (!res.ok) return res;
    if (res.value >= subject.passingGrade - EPSILON) {
      hi = mid;
    } else {
      lo = mid;
    }
  }

  let requiredScore = ceilTo2Decimals(hi, target.maxGrade);
  const verify = evalAt(requiredScore);
  if (!verify.ok) return verify;
  if (verify.value < subject.passingGrade - EPSILON) {
    const bumped = Math.min(
      target.maxGrade,
      Number((requiredScore + 0.01).toFixed(2)),
    );
    const verifyBumped = evalAt(bumped);
    if (!verifyBumped.ok) return verifyBumped;
    if (verifyBumped.value >= subject.passingGrade - EPSILON) {
      requiredScore = bumped;
    } else {
      return ok({
        status: "impossivel",
        variableName: target.name,
        variableLabel: target.label,
        maxGrade: target.maxGrade,
        maxAchievableScore,
      });
    }
  }

  return ok({
    status: "alcancavel",
    variableName: target.name,
    variableLabel: target.label,
    requiredScore,
    maxGrade: target.maxGrade,
  });
}
