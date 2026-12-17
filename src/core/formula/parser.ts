import { type Result, err, ok } from "../types";
import { type Token, tokenizeFormula } from "./lexer";

export const MAX_AST_DEPTH = 32;
export const MAX_FUNCTION_ARGS = 32;

export type FormulaAst =
  | { type: "number"; value: number; position: number }
  | { type: "variable"; name: string; position: number }
  | { type: "unary"; op: "+" | "-"; operand: FormulaAst; position: number }
  | {
      type: "binary";
      op: "+" | "-" | "*" | "/";
      left: FormulaAst;
      right: FormulaAst;
      position: number;
    }
  | { type: "call"; name: string; args: FormulaAst[]; position: number };

const SUPPORTED_FUNCTIONS = new Set(["avg", "min", "max", "clamp"]);

class Parser {
  private index = 0;

  constructor(private readonly tokens: Token[]) {}

  private peek(): Token {
    return this.tokens[this.index];
  }

  private advance(): Token {
    const current = this.tokens[this.index];
    if (current.type !== "EOF") this.index++;
    return current;
  }

  parse(): Result<FormulaAst> {
    if (this.peek().type === "EOF") {
      return err("SYNTAX_ERROR", "A fórmula não pode estar vazia.", {
        position: 0,
      });
    }

    const expr = this.parseExpr(1);
    if (!expr.ok) return expr;

    const leftover = this.peek();
    if (leftover.type !== "EOF") {
      if (leftover.type === "COMMA") {
        return err(
          "SYNTAX_ERROR",
          `Vírgula inesperada na posição ${leftover.position}. Use "." (ponto) para números decimais — vírgula separa apenas argumentos de funções.`,
          { position: leftover.position },
        );
      }
      return err(
        "SYNTAX_ERROR",
        `Token inesperado "${leftover.value}" na posição ${leftover.position}.`,
        { position: leftover.position },
      );
    }

    return expr;
  }

  private parseExpr(depth: number): Result<FormulaAst> {
    if (depth > MAX_AST_DEPTH) {
      return err(
        "EXPRESSION_TOO_COMPLEX",
        `A fórmula excede a profundidade máxima permitida (${MAX_AST_DEPTH}).`,
        { position: this.peek().position },
      );
    }

    let leftRes = this.parseTerm(depth + 1);
    if (!leftRes.ok) return leftRes;
    let left = leftRes.value;

    while (this.peek().type === "PLUS" || this.peek().type === "MINUS") {
      const opTok = this.advance();
      const rightRes = this.parseTerm(depth + 1);
      if (!rightRes.ok) return rightRes;
      left = {
        type: "binary",
        op: opTok.value as "+" | "-",
        left,
        right: rightRes.value,
        position: opTok.position,
      };
    }

    return ok(left);
  }

  private parseTerm(depth: number): Result<FormulaAst> {
    if (depth > MAX_AST_DEPTH) {
      return err(
        "EXPRESSION_TOO_COMPLEX",
        `A fórmula excede a profundidade máxima permitida (${MAX_AST_DEPTH}).`,
        { position: this.peek().position },
      );
    }

    let leftRes = this.parseUnary(depth + 1);
    if (!leftRes.ok) return leftRes;
    let left = leftRes.value;

    while (this.peek().type === "STAR" || this.peek().type === "SLASH") {
      const opTok = this.advance();
      const rightRes = this.parseUnary(depth + 1);
      if (!rightRes.ok) return rightRes;
      left = {
        type: "binary",
        op: opTok.value as "*" | "/",
        left,
        right: rightRes.value,
        position: opTok.position,
      };
    }

    return ok(left);
  }

  private parseUnary(depth: number): Result<FormulaAst> {
    if (depth > MAX_AST_DEPTH) {
      return err(
        "EXPRESSION_TOO_COMPLEX",
        `A fórmula excede a profundidade máxima permitida (${MAX_AST_DEPTH}).`,
        { position: this.peek().position },
      );
    }

    if (this.peek().type === "PLUS" || this.peek().type === "MINUS") {
      const opTok = this.advance();
      const operand = this.parseUnary(depth + 1);
      if (!operand.ok) return operand;
      return ok({
        type: "unary",
        op: opTok.value as "+" | "-",
        operand: operand.value,
        position: opTok.position,
      });
    }

    return this.parsePrimary(depth + 1);
  }

  private parsePrimary(depth: number): Result<FormulaAst> {
    if (depth > MAX_AST_DEPTH) {
      return err(
        "EXPRESSION_TOO_COMPLEX",
        `A fórmula excede a profundidade máxima permitida (${MAX_AST_DEPTH}).`,
        { position: this.peek().position },
      );
    }

    const tok = this.peek();

    if (tok.type === "NUMBER") {
      this.advance();
      const num = Number(tok.value);
      if (!Number.isFinite(num)) {
        return err("NON_FINITE_RESULT", `Número fora de faixa na posição ${tok.position}.`, {
          position: tok.position,
        });
      }
      return ok({ type: "number", value: num, position: tok.position });
    }

    if (tok.type === "IDENT") {
      this.advance();
      if (this.peek().type === "LPAREN") {
        return this.parseCall(tok, depth + 1);
      }
      return ok({ type: "variable", name: tok.value, position: tok.position });
    }

    if (tok.type === "LPAREN") {
      const openTok = this.advance();
      const inner = this.parseExpr(depth + 1);
      if (!inner.ok) return inner;
      if (this.peek().type !== "RPAREN") {
        const cur = this.peek();
        if (cur.type === "COMMA") {
          return err(
            "SYNTAX_ERROR",
            `Vírgula inesperada na posição ${cur.position}. Use "." (ponto) para números decimais.`,
            { position: cur.position },
          );
        }
        return err(
          "SYNTAX_ERROR",
          `Esperado ")" para fechar o parêntese aberto na posição ${openTok.position}.`,
          { position: cur.position },
        );
      }
      this.advance();
      return inner;
    }

    return err(
      "SYNTAX_ERROR",
      tok.type === "EOF"
        ? `Expressão incompleta na posição ${tok.position}.`
        : `Token inesperado "${tok.value}" na posição ${tok.position}.`,
      { position: tok.position },
    );
  }

  private parseCall(identTok: Token, depth: number): Result<FormulaAst> {
    this.advance(); // consume '('
    const fnName = identTok.value.toLowerCase();

    const args: FormulaAst[] = [];
    if (this.peek().type !== "RPAREN") {
      while (true) {
        if (args.length >= MAX_FUNCTION_ARGS) {
          return err(
            "EXPRESSION_TOO_COMPLEX",
            `Função "${identTok.value}" excede o limite de ${MAX_FUNCTION_ARGS} argumentos.`,
            { position: this.peek().position },
          );
        }
        const argRes = this.parseExpr(depth + 1);
        if (!argRes.ok) return argRes;
        args.push(argRes.value);

        if (this.peek().type === "COMMA") {
          this.advance();
          continue;
        }
        break;
      }
    }

    if (this.peek().type !== "RPAREN") {
      return err(
        "SYNTAX_ERROR",
        `Esperado ")" ao final da chamada "${identTok.value}(...)" na posição ${this.peek().position}.`,
        { position: this.peek().position },
      );
    }
    this.advance();

    if (!SUPPORTED_FUNCTIONS.has(fnName)) {
      return err(
        "UNKNOWN_FUNCTION",
        `Função desconhecida "${identTok.value}". Funções suportadas: avg, min, max, clamp.`,
        { position: identTok.position },
      );
    }

    if (fnName === "clamp") {
      if (args.length !== 3) {
        return err(
          "INVALID_ARITY",
          `A função clamp(x, lo, hi) exige exatamente 3 argumentos (recebeu ${args.length}).`,
          { position: identTok.position },
        );
      }
    } else if (args.length < 1) {
      return err(
        "INVALID_ARITY",
        `A função ${fnName}(...) exige ao menos 1 argumento.`,
        { position: identTok.position },
      );
    }

    return ok({
      type: "call",
      name: fnName,
      args,
      position: identTok.position,
    });
  }
}

export function parseFormula(expression: string): Result<FormulaAst> {
  const tokenized = tokenizeFormula(expression);
  if (!tokenized.ok) return tokenized;
  const parser = new Parser(tokenized.value);
  return parser.parse();
}

export function extractFormulaVariables(ast: FormulaAst): string[] {
  const seen = new Set<string>();
  const ordered: string[] = [];

  const visit = (node: FormulaAst) => {
    switch (node.type) {
      case "number":
        return;
      case "variable": {
        const key = node.name.toLowerCase();
        if (!seen.has(key)) {
          seen.add(key);
          ordered.push(node.name);
        }
        return;
      }
      case "unary":
        visit(node.operand);
        return;
      case "binary":
        visit(node.left);
        visit(node.right);
        return;
      case "call":
        for (const arg of node.args) visit(arg);
        return;
    }
  };

  visit(ast);
  return ordered;
}
