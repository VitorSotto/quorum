import { describe, expect, it } from "vitest";
import {
  evaluateAst,
  evaluateFormula,
  extractFormulaVariables,
  parseFormula,
} from "../formula";

describe("safe formula engine", () => {
  it("evaluates the specification example accurately", () => {
    const res = evaluateFormula(
      "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)",
      { P1: 5, SUB: 8, P2: 7, L1: 9, L2: 7 },
    );
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value).toBeCloseTo(7.6, 6);
  });

  it("respects operator precedence, associativity, parentheses and unary operators", () => {
    expect(evaluateFormula("2 + 3 * 4", {})).toEqual({ ok: true, value: 14 });
    expect(evaluateFormula("(2 + 3) * 4", {})).toEqual({ ok: true, value: 20 });
    expect(evaluateFormula("10 - 3 - 2", {})).toEqual({ ok: true, value: 5 });
    expect(evaluateFormula("20 / 4 / 2", {})).toEqual({ ok: true, value: 2.5 });
    expect(evaluateFormula("-P1 + 10", { P1: 3 })).toEqual({ ok: true, value: 7 });
    expect(evaluateFormula("--5 + +2", {})).toEqual({ ok: true, value: 7 });
    expect(evaluateFormula(".5 * P1", { P1: 8 })).toEqual({ ok: true, value: 4 });
  });

  it("evaluates avg, min, max, clamp and nested calls", () => {
    expect(evaluateFormula("avg(4, 6, 8)", {})).toEqual({ ok: true, value: 6 });
    expect(evaluateFormula("min(7, 2, 9)", {})).toEqual({ ok: true, value: 2 });
    expect(evaluateFormula("max(1, 5, 3)", {})).toEqual({ ok: true, value: 5 });
    expect(evaluateFormula("clamp(12, 0, 10)", {})).toEqual({ ok: true, value: 10 });
    expect(evaluateFormula("clamp(-2, 0, 10)", {})).toEqual({ ok: true, value: 0 });
    expect(
      evaluateFormula("clamp(avg(P1, P2) + BONUS, 0, 10)", {
        P1: 9,
        P2: 10,
        BONUS: 2,
      }),
    ).toEqual({ ok: true, value: 10 });
  });

  it("matches variable and function names case-insensitively", () => {
    const res = evaluateFormula("0.5 * p1 + 0.5 * MAX(p2, sub)", {
      P1: 8,
      P2: 4,
      SUB: 6,
    });
    expect(res.ok).toBe(true);
    if (res.ok) expect(res.value).toBeCloseTo(7, 6);
  });

  it("extracts unique referenced variables in order of appearance", () => {
    const parsed = parseFormula(
      "0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2, p1)",
    );
    expect(parsed.ok).toBe(true);
    if (parsed.ok) {
      expect(extractFormulaVariables(parsed.value)).toEqual([
        "P1",
        "SUB",
        "P2",
        "L1",
        "L2",
      ]);
    }
  });

  it("gives clear guidance when Brazilian decimal comma is used outside function args", () => {
    const res = parseFormula("0,4 * P1 + 0,6 * P2");
    expect(res.ok).toBe(false);
    if (!res.ok) {
      expect(res.error.code).toBe("SYNTAX_ERROR");
      expect(res.error.position).toBe(1);
      expect(res.error.message).toContain(".");
    }
  });

  it("rejects division by zero without Infinity or NaN", () => {
    const r1 = evaluateFormula("10 / 0", {});
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error.code).toBe("DIVISION_BY_ZERO");

    const r2 = evaluateFormula("P1 / (P2 - P2)", { P1: 8, P2: 5 });
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.code).toBe("DIVISION_BY_ZERO");
  });

  it("rejects empty formula, syntax errors, and unbalanced parentheses with position", () => {
    const empty = parseFormula("   ");
    expect(empty.ok).toBe(false);
    if (!empty.ok) expect(empty.error.code).toBe("SYNTAX_ERROR");

    const open = parseFormula("(P1 + P2");
    expect(open.ok).toBe(false);
    if (!open.ok) {
      expect(open.error.code).toBe("SYNTAX_ERROR");
      expect(open.error.position).toBeTypeOf("number");
    }

    const extra = parseFormula("P1 + P2)");
    expect(extra.ok).toBe(false);
    if (!extra.ok) {
      expect(extra.error.code).toBe("SYNTAX_ERROR");
      expect(extra.error.position).toBe(7);
    }
  });

  it("rejects unknown functions, prototype keys, invalid arity, and invalid clamp bounds", () => {
    for (const expr of ["pow(P1, 2)", "eval(1)", "constructor(1)"]) {
      const res = evaluateFormula(expr, { P1: 5 });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("UNKNOWN_FUNCTION");
    }

    for (const expr of ["avg()", "min()", "max()", "clamp(P1, 0)", "clamp(P1, 0, 10, 1)"]) {
      const res = evaluateFormula(expr, { P1: 5 });
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error.code).toBe("INVALID_ARITY");
    }

    const badClamp = evaluateFormula("clamp(5, 10, 0)", {});
    expect(badClamp.ok).toBe(false);
    if (!badClamp.ok) expect(badClamp.error.code).toBe("INVALID_CLAMP_BOUNDS");
  });

  it("rejects unknown variables including Object.prototype properties", () => {
    const r1 = evaluateFormula("P1 + P3", { P1: 7 });
    expect(r1.ok).toBe(false);
    if (!r1.ok) expect(r1.error.code).toBe("UNKNOWN_VARIABLE");

    const r2 = evaluateFormula("toString + 1", {});
    expect(r2.ok).toBe(false);
    if (!r2.ok) expect(r2.error.code).toBe("UNKNOWN_VARIABLE");
  });

  it("enforces DoS complexity limits (length > 500, depth > 32, args > 32) and non-finite overflow", () => {
    const tooLong = parseFormula("1 + ".repeat(150) + "1");
    expect(tooLong.ok).toBe(false);
    if (!tooLong.ok) expect(tooLong.error.code).toBe("EXPRESSION_TOO_COMPLEX");

    const tooDeep = parseFormula("(".repeat(40) + "1" + ")".repeat(40));
    expect(tooDeep.ok).toBe(false);
    if (!tooDeep.ok) expect(tooDeep.error.code).toBe("EXPRESSION_TOO_COMPLEX");

    // 10 nested parentheses / calls are well within MAX_AST_DEPTH (32)
    const tenDeep = evaluateFormula("(".repeat(10) + "P1 + 1" + ")".repeat(10), {
      P1: 5,
    });
    expect(tenDeep).toEqual({ ok: true, value: 6 });

    const tooManyArgs = parseFormula(`avg(${Array(33).fill("1").join(", ")})`);
    expect(tooManyArgs.ok).toBe(false);
    if (!tooManyArgs.ok) expect(tooManyArgs.error.code).toBe("EXPRESSION_TOO_COMPLEX");

    const parsedBig = parseFormula("P1 * P1");
    expect(parsedBig.ok).toBe(true);
    if (parsedBig.ok) {
      const overflow = evaluateAst(parsedBig.value, { P1: 1e200 });
      expect(overflow.ok).toBe(false);
      if (!overflow.ok) expect(overflow.error.code).toBe("NON_FINITE_RESULT");
    }
  });
});
