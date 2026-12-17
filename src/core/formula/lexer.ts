import { type Result, err, ok } from "../types";

export const MAX_FORMULA_LENGTH = 500;

export type TokenType =
  | "NUMBER"
  | "IDENT"
  | "PLUS"
  | "MINUS"
  | "STAR"
  | "SLASH"
  | "LPAREN"
  | "RPAREN"
  | "COMMA"
  | "EOF";

export interface Token {
  type: TokenType;
  value: string;
  position: number;
}

function isDigit(ch: string): boolean {
  return ch >= "0" && ch <= "9";
}

function isIdentStart(ch: string): boolean {
  return (ch >= "a" && ch <= "z") || (ch >= "A" && ch <= "Z") || ch === "_";
}

function isIdentPart(ch: string): boolean {
  return isIdentStart(ch) || isDigit(ch);
}

export function tokenizeFormula(input: string): Result<Token[]> {
  if (input.length > MAX_FORMULA_LENGTH) {
    return err(
      "EXPRESSION_TOO_COMPLEX",
      `A fórmula excede o limite máximo de ${MAX_FORMULA_LENGTH} caracteres.`,
      { position: MAX_FORMULA_LENGTH },
    );
  }

  const tokens: Token[] = [];
  let i = 0;

  while (i < input.length) {
    const ch = input[i];

    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      i++;
      continue;
    }

    if (isDigit(ch) || ch === ".") {
      const start = i;
      let hasDot = false;
      let hasDigit = false;

      while (i < input.length) {
        const c = input[i];
        if (isDigit(c)) {
          hasDigit = true;
          i++;
        } else if (c === ".") {
          if (hasDot) {
            return err(
              "SYNTAX_ERROR",
              `Número malformado com múltiplos pontos decimais na posição ${i}.`,
              { position: i },
            );
          }
          hasDot = true;
          i++;
        } else {
          break;
        }
      }

      if (!hasDigit) {
        return err("SYNTAX_ERROR", `Ponto decimal isolado na posição ${start}.`, {
          position: start,
        });
      }

      tokens.push({
        type: "NUMBER",
        value: input.slice(start, i),
        position: start,
      });
      continue;
    }

    if (isIdentStart(ch)) {
      const start = i;
      i++;
      while (i < input.length && isIdentPart(input[i])) {
        i++;
      }
      tokens.push({
        type: "IDENT",
        value: input.slice(start, i),
        position: start,
      });
      continue;
    }

    switch (ch) {
      case "+":
        tokens.push({ type: "PLUS", value: ch, position: i });
        i++;
        break;
      case "-":
        tokens.push({ type: "MINUS", value: ch, position: i });
        i++;
        break;
      case "*":
        tokens.push({ type: "STAR", value: ch, position: i });
        i++;
        break;
      case "/":
        tokens.push({ type: "SLASH", value: ch, position: i });
        i++;
        break;
      case "(":
        tokens.push({ type: "LPAREN", value: ch, position: i });
        i++;
        break;
      case ")":
        tokens.push({ type: "RPAREN", value: ch, position: i });
        i++;
        break;
      case ",":
        tokens.push({ type: "COMMA", value: ch, position: i });
        i++;
        break;
      default:
        return err(
          "SYNTAX_ERROR",
          `Caractere não suportado "${ch}" na posição ${i}.`,
          { position: i },
        );
    }
  }

  tokens.push({ type: "EOF", value: "", position: input.length });
  return ok(tokens);
}
