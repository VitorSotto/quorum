import { EPSILON, type Result, err, ok } from "../types";
import type { FormulaAst } from "./parser";

function evalNode(
  node: FormulaAst,
  envMap: Map<string, number>,
): Result<number> {
  switch (node.type) {
    case "number":
      return ok(node.value);

    case "variable": {
      const key = node.name.toLowerCase();
      if (!envMap.has(key)) {
        return err(
          "UNKNOWN_VARIABLE",
          `Variável "${node.name}" não cadastrada nesta disciplina.`,
          { position: node.position },
        );
      }
      const value = envMap.get(key)!;
      if (!Number.isFinite(value)) {
        return err(
          "NON_FINITE_RESULT",
          `Valor não finito para variável "${node.name}".`,
          { position: node.position },
        );
      }
      return ok(value);
    }

    case "unary": {
      const operand = evalNode(node.operand, envMap);
      if (!operand.ok) return operand;
      const val = node.op === "-" ? -operand.value : operand.value;
      if (!Number.isFinite(val)) {
        return err("NON_FINITE_RESULT", "Resultado numérico não finito.", {
          position: node.position,
        });
      }
      return ok(val);
    }

    case "binary": {
      const left = evalNode(node.left, envMap);
      if (!left.ok) return left;
      const right = evalNode(node.right, envMap);
      if (!right.ok) return right;

      let result: number;
      switch (node.op) {
        case "+":
          result = left.value + right.value;
          break;
        case "-":
          result = left.value - right.value;
          break;
        case "*":
          result = left.value * right.value;
          break;
        case "/":
          if (Math.abs(right.value) <= EPSILON) {
            return err("DIVISION_BY_ZERO", "Divisão por zero na fórmula.", {
              position: node.position,
            });
          }
          result = left.value / right.value;
          break;
      }

      if (!Number.isFinite(result)) {
        return err("NON_FINITE_RESULT", "Resultado numérico fora de faixa.", {
          position: node.position,
        });
      }
      return ok(result);
    }

    case "call": {
      const values: number[] = [];
      for (const arg of node.args) {
        const res = evalNode(arg, envMap);
        if (!res.ok) return res;
        values.push(res.value);
      }

      let result: number;
      switch (node.name) {
        case "avg": {
          const sum = values.reduce((acc, v) => acc + v, 0);
          result = sum / values.length;
          break;
        }
        case "min":
          result = Math.min(...values);
          break;
        case "max":
          result = Math.max(...values);
          break;
        case "clamp": {
          const [x, lo, hi] = values;
          if (lo > hi + EPSILON) {
            return err(
              "INVALID_CLAMP_BOUNDS",
              `Em clamp(x, lo, hi), o limite inferior (${lo}) não pode ser maior que o superior (${hi}).`,
              { position: node.position },
            );
          }
          result = Math.min(Math.max(x, lo), hi);
          break;
        }
        default:
          return err(
            "UNKNOWN_FUNCTION",
            `Função desconhecida "${node.name}".`,
            { position: node.position },
          );
      }

      if (!Number.isFinite(result)) {
        return err("NON_FINITE_RESULT", "Resultado numérico não finito.", {
          position: node.position,
        });
      }
      return ok(result);
    }
  }
}

export function evaluateAst(
  ast: FormulaAst,
  env: Record<string, number>,
): Result<number> {
  const envMap = new Map<string, number>();
  for (const key of Object.keys(env)) {
    envMap.set(key.toLowerCase(), env[key]);
  }
  return evalNode(ast, envMap);
}
