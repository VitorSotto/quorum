import type { Result } from "../types";
import { evaluateAst } from "./evaluator";
import {
  type FormulaAst,
  MAX_AST_DEPTH,
  MAX_FUNCTION_ARGS,
  extractFormulaVariables,
  parseFormula,
} from "./parser";
import { MAX_FORMULA_LENGTH, type Token, tokenizeFormula } from "./lexer";

export {
  type FormulaAst,
  type Token,
  MAX_FORMULA_LENGTH,
  MAX_AST_DEPTH,
  MAX_FUNCTION_ARGS,
  tokenizeFormula,
  parseFormula,
  extractFormulaVariables,
  evaluateAst,
};

export function evaluateFormula(
  expression: string,
  env: Record<string, number>,
): Result<number> {
  const parsed = parseFormula(expression);
  if (!parsed.ok) return parsed;
  return evaluateAst(parsed.value, env);
}
