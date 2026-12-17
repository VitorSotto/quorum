# Quorum Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Construir o **Quorum**, aplicativo local-first de controle de faltas (com calendário letivo, grade semanal e feriados offline) e motor flexível de notas com parser seguro próprio e simulador de meta, compartilhando domínio e UI entre App Desktop (Tauri v2 + Rust + SQLite) e Landing Page + Demo Web (Next.js Static Export + IndexedDB).

**Architecture:** Repositório único Next.js (`output: "export"`) + `src-tauri/` com separação estrita em três camadas: `src/core/` (domínio puro em TypeScript, zero IO/DOM), `src/repositories/` (padrão Adapter/Repository alternando `IndexedDbRepository` na Web e `TauriSqliteRepository` no Desktop via `invoke`) e `src/app/` + `src/components/` (interface compartilhada em `shadcn/ui`). O backend Rust (`src-tauri/src/db.rs`) encapsula schema, FKs com `ON DELETE CASCADE`, transações e testes unitários em SQLite in-memory.

**Tech Stack:** Next.js (App Router, Static Export), React, TypeScript, Tailwind CSS, `shadcn/ui`, `pnpm 12.29.0`, `Vitest` + `fake-indexeddb`, `idb`, Tauri v2, Rust `1.100.1`, `rusqlite` (`bundled`), `serde`.

**Spec:** [PROJETO.md](../../../PROJETO.md)

## Global Constraints

- **Segurança do parser (`RNF01`):** 100% Recursive Descent próprio em `src/core/formula/`; proibido `eval()`, `new Function()`, `vm` ou lib de expressão externa. Limites rígidos: máximo `500` caracteres, profundidade máxima de AST `32`, máximo `32` argumentos por chamada de função.
- **Offline-first e escopo (`RNF02`):** zero chamadas de rede para o funcionamento do app (incluindo cálculo de feriados BR); sem autenticação, contas, nuvem/Supabase, scraping SIGAA ou credenciais/dados sensíveis no repositório.
- **Domínio único (`RNF03`):** todo cálculo de calendário, faltas, notas, fórmula e simulação reside em `src/core/` e é executado igualmente na Web e no Desktop.
- **Determinismo numérico (`RNF05`):** comparações de limite usam `EPSILON = 1e-9`; exibição com 2 casas decimais; simulador arredonda meta para cima em múltiplos de `0.01`.
- **Static Export (`RF12`):** `next.config.ts` usa `output: "export"` e `images: { unoptimized: true }` (zero API routes ou SSR dinâmico); saída em `out/` compatível com Vercel e Tauri (`frontendDist: "../out"`).
- **Gate obrigatório de UI/UX antes do Marco 3:** ativar `ui-ux-pro-max-skill` e apresentar múltiplas propostas visuais/de layout para aprovação explícita do usuário antes de instalar `shadcn/ui` ou codar qualquer tela.
- **Rastreabilidade (`RNF06`):** TDD por tarefa, atualização factual de `DEVLOG.md` ao fim de cada marco (com saídas reais de teste) e commits atômicos em Conventional Commits somente após testes verdes e aprovação do usuário.

## Review Focus

1. **Desvio de fuso horário em datas civis `YYYY-MM-DD`:** `new Date("2026-08-03")` em UTC-3 desloca para domingo (`2026-08-02`), errando o dia da semana e o desconto de feriados → toda aritmética de calendário em `src/core/calendar.ts` usa componentes civis inteiros/UTC puros (`Date.UTC`), fixado por teste em Task 2 (incluindo ano bissexto `2028-02-29`).
2. **Vírgula decimal brasileira em fórmula livre:** alunos frequentemente digitam `0,4 * P1 + 0,6 * P2` em vez de ponto → o parser deve emitir `SYNTAX_ERROR` com mensagem orientando uso de `.` para decimais (sem travar nem avaliar errado), fixado por teste em Task 3.
3. **Platôs planos e tetos no Simulador de Meta:** expressões como `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` são constantes em `[0, P1]` e só crescem acima de `P1`, enquanto `clamp(P1 + BONUS, 0, 10)` satura em `10` → a varredura em grade (`N=200`) + busca binária deve localizar a menor nota exata sem falhar em regiões planas nem retornar valor acima de `maxGrade`, fixado por testes em Task 4.
4. **Exclusão em cascata e integridade entre IndexedDB e SQLite:** excluir um semestre ou disciplina deve remover todos os filhos (`semester_holidays`, `subject_schedule`, `absences`, `grade_variables`) sem deixar órfãos, e excluir o semestre ativo não pode quebrar o estado quando outros semestres existirem → fixado por testes de contrato em Task 6 (IndexedDB) e Task 12 (Rust SQLite).
5. **Importação de backup JSON inválido ou com referências órfãs:** importar JSON malformado, com `schemaVersion` errada ou `subject.semesterId` inexistente deve ser rejeitado antes de qualquer escrita, mantendo os dados atuais intactos → fixado por testes em Tasks 5, 6 e 12.

---

## Marco 1 — Core/Domínio + Calendário/Feriados + Parser Seguro + Simulador

> **Gate do Marco 1:** ao finalizar Task 5, rodar `pnpm test`, atualizar `DEVLOG.md` com os resultados reais observados e aguardar aprovação do usuário antes do commit e do Marco 2.

### Task 1: Workspace Bootstrap + Domain Types & Entity Validation (`RF01`–`RF05`)

**Files:**
- Create: `package.json`, `tsconfig.json`, `vitest.config.ts`, `next.config.ts`, `postcss.config.mjs`
- Create: `src/core/types.ts`
- Create: `src/core/validation.ts`
- Test: `src/core/__tests__/validation.test.ts`

**Interfaces:**
- Consumes: none
- Produces (`src/core/types.ts`):
  - `GradingMode = "guided_arithmetic" | "guided_weighted" | "formula"`
  - `WorkloadMode = "calendar" | "manual"`
  - `Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6`
  - `AttendanceStatus = "seguro" | "atencao" | "reprovado"`
  - `Holiday`, `Semester`, `ClassMeeting`, `Subject`, `Absence`, `GradeVariable`, `BackupPayloadV1`
  - `DomainErrorCode` (todos os códigos da Seção 5.4 de `PROJETO.md`) e `DomainError` (`code`, `message`, `position?: number`, `field?: string`)
  - `Result<T> = { ok: true; value: T } | { ok: false; error: DomainError }`
  - `RESERVED_IDENTIFIERS = ["avg", "min", "max", "clamp"] as const`
  - `EPSILON = 1e-9`
- Produces (`src/core/validation.ts`):
  - `isValidIsoDate(value: string): boolean`
  - `validateSemester(semester: Semester): Result<Semester>`
  - `validateSubject(subject: Subject, semester?: Semester): Result<Subject>`
  - `validateAbsence(absence: Absence): Result<Absence>`
  - `validateGradeVariable(variable: GradeVariable, existing: GradeVariable[]): Result<GradeVariable>`

- [ ] **Step 1: Inicializar `package.json` e toolchain mínimo (Next.js, React, TypeScript, Vitest, Tailwind v4)**
  - Configurar scripts: `dev`, `build`, `test` (`vitest run`), `test:watch` (`vitest`), `typecheck` (`tsc --noEmit`).
  - Configurar `next.config.ts` com `output: "export"`, `trailingSlash: true` e `images: { unoptimized: true }` (garante `out/index.html` e `out/app/index.html` estáveis tanto na Vercel quanto no Tauri).
  - Instalar dependências via `pnpm install`.

- [ ] **Step 2: Escrever testes falhando em `src/core/__tests__/validation.test.ts`**
  - `isValidIsoDate`: aceita `"2026-08-03"` e `"2028-02-29"`; rejeita `"2026-02-29"`, `"2026-13-01"`, `"03/08/2026"`.
  - `validateSemester`: rejeita `name` vazio; rejeita apenas `startDate` sem `endDate` (`INVALID_SEMESTER_DATES`); rejeita `endDate < startDate` (`INVALID_SEMESTER_DATES`); rejeita feriados com data duplicada ou inválida (`INVALID_HOLIDAY`).
  - `validateSubject`: rejeita `totalHours <= 0` ou `hoursPerClass <= 0` ou `hoursPerClass > totalHours` em modo `manual` (`INVALID_WORKLOAD`); rejeita `minAttendancePct` fora de `[0, 100]` (`INVALID_MIN_ATTENDANCE`); rejeita `passingGrade < 0` (`INVALID_PASSING_GRADE`); rejeita `schedule` com `weekday` duplicado ou `classesCount <= 0` (`INVALID_SCHEDULE`); rejeita modo `calendar` sem `startDate`/`endDate` no semestre ou com `schedule` vazio (`EMPTY_CALENDAR_WORKLOAD`).
  - `validateAbsence`: rejeita `classesMissed <= 0`, não inteiro (`1.5`), ou `date` inválida (`INVALID_ABSENCE`).
  - `validateGradeVariable`: rejeita nomes inválidos (`"1P"`, `"P 1"`), palavras reservadas (`"avg"`, `"MAX"`, `"clamp"` → `INVALID_VARIABLE_NAME`), duplicatas case-insensitive (`"p1"` quando `"P1"` já existe com outro `id` → `DUPLICATE_VARIABLE`), `maxGrade <= 0` ou `score` fora de `[0, maxGrade]` (`INVALID_GRADE_VALUE`); aceita `score: null` e atualização da mesma variável (`same id`).

- [ ] **Step 3: Rodar `pnpm test src/core/__tests__/validation.test.ts` e confirmar falha (módulos ainda não existem)**

- [ ] **Step 4: Implementar `src/core/types.ts` e `src/core/validation.ts`**
  - Validar datas civis verificando `UTCFullYear/UTCMonth/UTCDate` de volta para evitar rollover silencioso (`2026-02-30` → `2026-03-02`).

- [ ] **Step 5: Rodar `pnpm test src/core/__tests__/validation.test.ts` e `pnpm typecheck` — esperado: PASS**

---

### Task 2: Calendário Brasileiro Offline, Feriados e Cálculo de Frequência (`RF01`, `RF02`, `RF03`, `RF04`)

**Files:**
- Create: `src/core/calendar.ts`
- Create: `src/core/attendance.ts`
- Test: `src/core/__tests__/calendar.test.ts`
- Test: `src/core/__tests__/attendance.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/validation.ts`
- Produces (`src/core/calendar.ts`):
  - `parseCivilDate(iso: string): { year: number; month: number; day: number }`
  - `getWeekday(iso: string): Weekday`
  - `computeEasterDate(year: number): string` (algoritmo de Meeus-Jones-Butcher, retorna `YYYY-MM-DD`)
  - `getBrazilianNationalHolidays(year: number): Holiday[]`
  - `getNationalHolidaysInRange(startDate: string, endDate: string): Holiday[]`
  - `computeCalendarWorkload(startDate: string, endDate: string, schedule: ClassMeeting[], holidays: Holiday[], hoursPerClass: number): { scheduledDaysCount: number; totalClasses: number; totalHours: number; skippedHolidayDates: string[] }`
  - `inspectAbsenceDate(date: string, semester: Semester, subject: Subject): { suggestedClasses: number; isHoliday: boolean; holidayName?: string; isScheduledDay: boolean; isOutsideSemester: boolean }`
- Produces (`src/core/attendance.ts`):
  - `AttendanceSummary`: `{ effectiveTotalClasses: number; effectiveTotalHours: number; scheduledDaysCount?: number; totalClassesMissed: number; totalHoursMissed: number; maxAllowedHours: number; maxAllowedClasses: number; remainingHours: number; remainingClasses: number; attendancePct: number; exceededTotalHours: boolean; status: AttendanceStatus }`
  - `calculateAttendance(subject: Subject, absences: Absence[], semester?: Semester): Result<AttendanceSummary>`

- [ ] **Step 1: Escrever testes falhando em `src/core/__tests__/calendar.test.ts` e `attendance.test.ts`**
  - `calendar.test.ts`:
    - `computeEasterDate(2026)` === `"2026-04-05"`, `computeEasterDate(2027)` === `"2027-03-28"`, `computeEasterDate(2028)` === `"2028-04-16"`.
    - `getNationalHolidaysInRange("2026-08-03", "2026-12-05")` retorna exatamente `2026-09-07`, `2026-10-12`, `2026-11-02`, `2026-11-15`, `2026-11-20` (com `source: "national"`).
    - **Review Focus #1 (timezone & bissexto):** `getWeekday("2026-08-03") === 1` (segunda-feira) independente de timezone local; intervalo atravessando `2028-02-29` conta corretamente o dia bissexto.
    - `computeCalendarWorkload`: período de 2 semanas com Seg (`2` aulas) + Qua (`1` aula) e 1 feriado na segunda → desconta exatamente `2` aulas e lista a data em `skippedHolidayDates`; retorna `totalClasses = 0` se todos os encontros caírem em feriados.
    - `inspectAbsenceDate`: em segunda letiva sugere `2` aulas (`isScheduledDay: true, isHoliday: false`); em `2026-09-07` sinaliza `isHoliday: true`; em sexta sem aula sinaliza `isScheduledDay: false` com `suggestedClasses: 1`.
  - `attendance.test.ts`:
    - Disciplina manual `60h`, `hoursPerClass=2`, `minAttendancePct=75` (`maxAllowedHours=15`, `maxAllowedClasses=7`):
      - `0` faltas → `100%`, `remainingClasses=7`, `seguro`.
      - `6` aulas (`12h`) → `80%`, `remainingClasses=1`, `atencao`.
      - `7` aulas (`14h`) → `76.67%`, `remainingHours=1`, `remainingClasses=0`, `atencao`.
      - `8` aulas (`16h`) → `73.33%`, `remainingClasses=0`, `reprovado`.
    - Disciplina manual `64h`, `hoursPerClass=4`, `minAttendancePct=75` → `maxAllowedClasses=4`; `4` faltas de `1` bloco (`16h`) → `75%`, `remainingClasses=0`, `atencao`; `5` faltas (`20h`) → `reprovado`.
    - Modo `calendar`: deriva `effectiveTotalClasses` e `effectiveTotalHours` descontando feriados do semestre; retorna erro `EMPTY_CALENDAR_WORKLOAD` se o calendário resultar em `0` aulas.
    - Excesso de faltas (`totalHoursMissed > effectiveTotalHours`): `attendancePct === 0`, `remainingHours === 0`, `remainingClasses === 0`, `exceededTotalHours === true`, `status === "reprovado"`.

- [ ] **Step 2: Rodar `pnpm test src/core/__tests__/calendar.test.ts src/core/__tests__/attendance.test.ts` e confirmar falha**

- [ ] **Step 3: Implementar `src/core/calendar.ts` e `src/core/attendance.ts`**
  - Iterar datas usando `Date.UTC(y, m - 1, d)` incrementando por dias inteiros para imunidade total a DST/fuso horário.
  - Em `calculateAttendance`, usar `EPSILON = 1e-9` na comparação `totalHoursMissed > maxAllowedHours + EPSILON` e `floor((remainingHours + EPSILON) / hoursPerClass)`.

- [ ] **Step 4: Rodar `pnpm test` — esperado: PASS**

---

### Task 3: Motor de Fórmulas Seguro — Lexer, Parser Recursive Descent e Avaliador AST (`RF07`, `RNF01`)

**Files:**
- Create: `src/core/formula/lexer.ts`
- Create: `src/core/formula/parser.ts`
- Create: `src/core/formula/evaluator.ts`
- Create: `src/core/formula/index.ts`
- Test: `src/core/__tests__/formula.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`
- Produces (`src/core/formula/index.ts`):
  - `FormulaAst` (discriminated union: `NumberLiteral`, `VariableRef`, `UnaryOp`, `BinaryOp`, `FunctionCall`)
  - `parseFormula(expression: string): Result<FormulaAst>`
  - `extractFormulaVariables(ast: FormulaAst): string[]` (nomes únicos normalizados preservando ordem de aparição)
  - `evaluateAst(ast: FormulaAst, env: Record<string, number>): Result<number>` (lookup case-insensitive no `env`)
  - `evaluateFormula(expression: string, env: Record<string, number>): Result<number>`

- [ ] **Step 1: Escrever testes falhando em `src/core/__tests__/formula.test.ts`**
  - Expressão do enunciado: `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` com `{ P1: 5, SUB: 8, P2: 7, L1: 9, L2: 7 }` → `7.6`.
  - Precedência e associatividade: `2 + 3 * 4 === 14`, `(2 + 3) * 4 === 20`, `10 - 3 - 2 === 5`, `20 / 4 / 2 === 2.5`, `-P1 + 10` e `--5 === 5`.
  - Funções: `avg(4, 6, 8) === 6`, `min(7, 2, 9) === 2`, `max(1, 5, 3) === 5`, `clamp(12, 0, 10) === 10`, `clamp(-2, 0, 10) === 0`, aninhamento `clamp(avg(P1, P2) + BONUS, 0, 10)`.
  - Case-insensitive em variáveis e funções: `0.5 * p1 + 0.5 * MAX(p2, sub)` resolve corretamente com `{ P1: 8, P2: 4, SUB: 6 }`.
  - **Review Focus #2 (vírgula decimal brasileira):** `"0,4 * P1 + 0,6 * P2"` retorna `ok: false`, `code: "SYNTAX_ERROR"` com `position: 1` e mensagem mencionando uso de `.`.
  - Casos de fronteira e segurança (`RNF01`):
    - Divisão por zero: `"10 / 0"` e `"P1 / (P2 - P2)"` → `DIVISION_BY_ZERO`.
    - Fórmula vazia / espaços → `SYNTAX_ERROR`.
    - Parênteses desbalanceados (`"(P1 + P2"`, `"P1 + P2)"`) → `SYNTAX_ERROR` com `position`.
    - Função desconhecida (`"pow(P1, 2)"`, `"eval(1)"`, `"constructor(1)"`) → `UNKNOWN_FUNCTION`.
    - Aridade inválida (`"avg()"`, `"min()"`, `"clamp(P1, 0)"`, `"clamp(P1, 0, 10, 1)"`) → `INVALID_ARITY`.
    - Limites inválidos de clamp (`"clamp(5, 10, 0)"`) → `INVALID_CLAMP_BOUNDS`.
    - Variável ausente (`"P1 + P3"` sem `P3`) → `UNKNOWN_VARIABLE`.
    - Expressão > `500` chars, profundidade > `32` (`"(".repeat(40) + "1" + ")".repeat(40)`), ou > `32` argumentos → `EXPRESSION_TOO_COMPLEX`.
    - Overflow (`"1e308 * 1e308"` ou multiplicação repetida levando a `Infinity`) → `NON_FINITE_RESULT`.
  - `extractFormulaVariables` retorna `["P1", "SUB", "P2", "L1", "L2"]` sem duplicatas.

- [ ] **Step 2: Rodar `pnpm test src/core/__tests__/formula.test.ts` e confirmar falha**

- [ ] **Step 3: Implementar `lexer.ts`, `parser.ts`, `evaluator.ts` e `index.ts`**
  - Seguir exatamente a gramática EBNF da Seção 5.2 de `PROJETO.md`; rastrear `depth` em cada recursão do parser; normalizar chaves do `env` para lowercase em `Map<string, number>` no avaliador (nunca acessar `Object.prototype` como `toString`/`constructor`).

- [ ] **Step 4: Rodar `pnpm test src/core/__tests__/formula.test.ts` — esperado: PASS**

---

### Task 4: Motor de Notas (Guiado + Fórmula Livre) e Simulador de Meta (`RF05`, `RF06`, `RF07`, `RF08`)

**Files:**
- Create: `src/core/grades.ts`
- Create: `src/core/simulator.ts`
- Test: `src/core/__tests__/grades.test.ts`
- Test: `src/core/__tests__/simulator.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/formula/index.ts`
- Produces (`src/core/grades.ts`):
  - `GradeSummary`: `{ currentScore: number; maxPotentialScore: number; partialLaunchedAvg: number | null; launchedCount: number; pendingCount: number; passingGrade: number; status: "aprovado" | "em_andamento" | "reprovado"; referencedVariables: string[] }`
  - `buildGuidedAst(mode: "guided_arithmetic" | "guided_weighted", variables: GradeVariable[]): Result<FormulaAst>`
  - `calculateGrades(subject: Subject, variables: GradeVariable[]): Result<GradeSummary>`
- Produces (`src/core/simulator.ts`):
  - `GoalSimulationResult`:
    - `{ status: "ja_aprovado"; variableName: string; variableLabel: string; requiredScore: 0; maxGrade: number; scoreAtZero: number }`
    - `| { status: "alcancavel"; variableName: string; variableLabel: string; requiredScore: number; maxGrade: number }`
    - `| { status: "impossivel"; variableName: string; variableLabel: string; maxGrade: number; maxAchievableScore: number }`
    - `| { status: "sem_pendentes" | "multiplas_pendentes"; pendingVariables: string[] }`
  - `simulateGoal(subject: Subject, variables: GradeVariable[]): Result<GoalSimulationResult>`

- [ ] **Step 1: Escrever testes falhando em `src/core/__tests__/grades.test.ts` e `simulator.test.ts`**
  - `grades.test.ts`:
    - Modo Guiado Aritmético: `P1=8`, `P2=null (max 10)` → `currentScore=4.0`, `maxPotentialScore=9.0`, `partialLaunchedAvg=8.0`, `status="em_andamento"`.
    - Modo Guiado Ponderado: `P1=8 (peso 4)`, `P2=null (max 10, peso 6)` → `currentScore=3.2`, `maxPotentialScore=9.2`, `partialLaunchedAvg=8.0`; pesos somando `0` → erro `ZERO_TOTAL_WEIGHT`.
    - Modo Fórmula Livre: `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` com `P2` pendente → avalia `currentScore` (`P2=0`) e `maxPotentialScore` (`P2=10`), `partialLaunchedAvg=null`.
    - Status final quando `pendingCount === 0`: `>= passingGrade - 1e-9` → `"aprovado"`, abaixo → `"reprovado"`; quando ainda há pendentes e `currentScore >= passingGrade` → `"aprovado"`; quando `maxPotentialScore < passingGrade` → `"reprovado"`.
  - `simulator.test.ts`:
    - Linear (Guiado Ponderado): `P1=4 (peso 4)`, `P2=null (peso 6, max 10)`, `passingGrade=6.0` → `alcancavel`, `requiredScore === 7.34` (`4*0.4 + 7.34*0.6 = 6.004 >= 6.0`, arredondado para cima em `0.01`).
    - **Review Focus #3 (platô plano com `max` e teto com `clamp`):**
      - `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` com `P1=5, P2=4, L1=8, L2=8, SUB=null (max 10)`, `passingGrade=6.0` → platô em `[0, 5]` onde nota = `5.2`, sobe a partir de `5` → `alcancavel`, `requiredScore === 7.00`.
      - Mesma fórmula com `P2=7` → `f(0) = 6.4 >= 6.0` → `ja_aprovado`, `requiredScore === 0`.
      - Mesma fórmula com `P2=0, L1=0, L2=0` → `maxAchievableScore = 4.0 < 6.0` → `impossivel`.
      - Fórmula com `clamp(0.5 * P1 + 0.5 * P2, 0, 5.5)` e `passingGrade=6.0` → `impossivel` (`maxAchievableScore === 5.5`).
    - Variável não referenciada pela fórmula pendente (ex.: `EXTRA=null` não aparece na fórmula) não bloqueia simulação quando exatamente 1 variável *referenciada* está pendente.
    - `0` pendentes → `sem_pendentes`; `2` pendentes → `multiplas_pendentes`.

- [ ] **Step 2: Rodar `pnpm test src/core/__tests__/grades.test.ts src/core/__tests__/simulator.test.ts` e confirmar falha**

- [ ] **Step 3: Implementar `src/core/grades.ts` e `src/core/simulator.ts`**
  - Em `simulator.ts`, reutilizar a mesma AST (de `buildGuidedAst` ou `parseFormula`): testar `x = 0`; varrer grade uniforme `N = 200` em `[0, maxGrade]` para detectar o primeiro ponto `b` com `f(b) >= passingGrade - EPSILON`; refinar `[a, b]` com 40 iterações de busca binária; arredondar para cima em `0.01` (`Math.ceil((val - EPSILON) * 100) / 100`, limitado a `maxGrade`) e validar `f(rounded) >= passingGrade - EPSILON`.

- [ ] **Step 4: Rodar `pnpm test` — esperado: PASS**

---

### Task 5: Backup JSON Versionado e Seed de Demonstração (`RF09`, `RF10`)

**Files:**
- Create: `src/core/backup.ts`
- Create: `src/core/seed.ts`
- Test: `src/core/__tests__/backup.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/validation.ts`, `src/core/calendar.ts`, `src/core/attendance.ts`, `src/core/grades.ts`, `src/core/simulator.ts`
- Produces (`src/core/backup.ts`):
  - `serializeBackup(data: BackupPayloadV1["data"], exportedAt?: string): string`
  - `parseBackupJson(rawJson: string): Result<BackupPayloadV1>`
- Produces (`src/core/seed.ts`):
  - `createDemoSeed(): BackupPayloadV1` (semestre `"2026/2"` com `startDate="2026-08-03"`, `endDate="2026-12-05"`, feriados nacionais BR + 1 recesso customizado, e 4 disciplinas realistas cobrindo: status `seguro`, `atencao`, `reprovado`, Modo Guiado aritmético/ponderado e Modo Fórmula Livre com 1 variável pendente pronta para o Simulador de Meta)

- [ ] **Step 1: Escrever testes falhando em `src/core/__tests__/backup.test.ts`**
  - Round-trip: `serializeBackup(seed.data)` → `parseBackupJson` retorna payload idêntico.
  - Integridade do `createDemoSeed()`: todas as entidades passam por `validateSemester`/`validateSubject`/`validateAbsence`/`validateGradeVariable`; `calculateAttendance` produz pelo menos 1 disciplina `seguro`, 1 `atencao` e 1 `reprovado`; pelo menos 1 disciplina em modo `formula` produz `simulateGoal().value.status === "alcancavel"`.
  - **Review Focus #5 (rejeição de backup inválido):**
    - JSON malformado (`"{invalid"`) → `INVALID_BACKUP_SCHEMA`.
    - `schemaVersion: 2` ou `app !== "quorum"` → `INVALID_BACKUP_SCHEMA`.
    - `subject.semesterId` apontando para semestre inexistente (FK órfã) → `INVALID_BACKUP_SCHEMA`.
    - `absence.subjectId` ou `gradeVariable.subjectId` órfão → `INVALID_BACKUP_SCHEMA`.
    - Entidade interna inválida (ex.: `minAttendancePct: 150` ou `classesMissed: 0`) → `INVALID_BACKUP_SCHEMA`.

- [ ] **Step 2: Rodar `pnpm test src/core/__tests__/backup.test.ts` e confirmar falha**

- [ ] **Step 3: Implementar `src/core/backup.ts` e `src/core/seed.ts`**

- [ ] **Step 4: Rodar suite completa do Marco 1 (`pnpm test` e `pnpm typecheck`) — esperado: 100% PASS**

- [ ] **Step 5: Atualizar `DEVLOG.md` com os resultados reais do Marco 1 e aguardar aprovação do usuário para o commit `feat(core): implement domain, calendar, safe formula parser, simulator and backup`**

---

## Marco 2 — Camada de Repositório Web (IndexedDB) + Seed + Import/Export

> **Gate do Marco 2:** ao finalizar Task 6, rodar `pnpm test`, atualizar `DEVLOG.md` e aguardar aprovação do usuário antes do commit e do Marco 3.

### Task 6: Contrato `QuorumRepository`, `IndexedDbRepository` e Factory de Runtime (`RF01`–`RF05`, `RF09`–`RF11`)

**Files:**
- Create: `src/repositories/types.ts`
- Create: `src/repositories/indexeddb.ts`
- Create: `src/repositories/runtime.ts`
- Test: `src/repositories/__tests__/indexeddb.test.ts`

**Interfaces:**
- Consumes: `src/core/types.ts`, `src/core/backup.ts`, `src/core/seed.ts`
- Produces (`src/repositories/types.ts`):
  - `QuorumRepository` (exatamente os métodos da Seção 6.2 de `PROJETO.md`)
- Produces (`src/repositories/indexeddb.ts`):
  - `createIndexedDbRepository(dbName?: string): QuorumRepository`
- Produces (`src/repositories/runtime.ts`):
  - `RuntimeTarget = "tauri" | "web"`
  - `detectRuntime(): RuntimeTarget` (detecta `typeof window !== "undefined" && "__TAURI_INTERNALS__" in window`)
  - `getRepository(): QuorumRepository` (retorna singleton `IndexedDbRepository` na Web; delega para `TauriSqliteRepository` quando em Tauri — stub conectado na Task 12)

- [ ] **Step 1: Instalar `idb` e `fake-indexeddb` (devDependency) via `pnpm add idb && pnpm add -D fake-indexeddb`**

- [ ] **Step 2: Escrever testes de contrato falhando em `src/repositories/__tests__/indexeddb.test.ts`**
  - CRUD completo de `Semester` (incluindo `startDate`, `endDate`, `holidays`), `Subject` (incluindo `schedule` e `workloadMode`), `Absence` e `GradeVariable`.
  - `setActiveSemester`: garante que apenas 1 semestre permanece `isActive: true`.
  - **Review Focus #4 (cascade sem órfãos):** `deleteSemester` remove o semestre e todas as suas disciplinas, faltas e variáveis; `deleteSubject` remove apenas a disciplina e seus filhos; após excluir semestre ativo havendo outro, a listagem não corrompe.
  - `exportAll` + `clearAll` + `importAll(createDemoSeed())`: restaura todos os registros com fidelidade exata.
  - **Review Focus #5 (atomicidade na importação):** `importAll` rejeita payload com FK órfã/inválido via `parseBackupJson` *antes* de abrir a transação, preservando 100% dos dados previamente gravados no IndexedDB.

- [ ] **Step 3: Rodar `pnpm test src/repositories/__tests__/indexeddb.test.ts` e confirmar falha**

- [ ] **Step 4: Implementar `src/repositories/types.ts`, `src/repositories/indexeddb.ts` e `src/repositories/runtime.ts`**
  - Usar 4 object stores (`semesters`, `subjects`, `absences`, `gradeVariables`) com índices `by-semesterId` e `by-subjectId`; executar `setActiveSemester`, `deleteSemester`, `deleteSubject`, `importAll` e `clearAll` em transações `readwrite` únicas.

- [ ] **Step 5: Rodar `pnpm test` e `pnpm typecheck` — esperado: 100% PASS**

- [ ] **Step 6: Atualizar `DEVLOG.md` com os resultados reais do Marco 2 e aguardar aprovação do usuário para o commit `feat(repo): add QuorumRepository contract and IndexedDB adapter`**

---

## Marco 3 — UI/UX Ideation Gate + Design System (`ui-ux-pro-max-skill` + `shadcn/ui`) + Landing Page + App Web

> **Gate Duplo do Marco 3:**
> 1. **Antes de qualquer código de UI (Task 7):** ativar `ui-ux-pro-max-skill` e apresentar **3 propostas visuais/de layout distintas** para o usuário escolher. Só codar após a escolha!
> 2. **Ao finalizar Task 11:** rodar `pnpm test`, `pnpm typecheck` e `pnpm build` (Static Export em `out/`), atualizar `DEVLOG.md` e aguardar aprovação antes do commit e do Marco 4.

### Task 7: Ideação de Interface (`ui-ux-pro-max-skill`) + Setup `shadcn/ui` (`RNF04`)

**Files:**
- Create: `components.json`, `src/lib/utils.ts`, `src/app/globals.css`, `src/app/layout.tsx`
- Create: `src/components/ui/*` (instalados via `shadcn/ui`: `button`, `card`, `badge`, `dialog`, `alert-dialog`, `input`, `label`, `select`, `tabs`, `progress`, `separator`, `tooltip`, `switch`, `table`, `dropdown-menu`, `sonner`)

**Interfaces:**
- Consumes: identidade base (`assets/icon.svg`, emerald `#059669`), `PROJETO.md`
- Produces: tokens semânticos em `src/app/globals.css`, layout raiz em `src/app/layout.tsx`, componentes primitivos em `src/components/ui/*`

- [ ] **Step 1: Ler e aplicar `ui-ux-pro-max-skill` e `shadcn` skill**
- [ ] **Step 2: Apresentar 3 propostas visuais e de arquitetura de tela** (paleta, tipografia, estrutura da Landing `/` e do Dashboard `/app` com grade semanal, cards de frequência e editor de fórmula/simulador) — opcionalmente com preview HTML via `html_preview`/`html_render` — e **aguardar escolha explícita do usuário**.
- [ ] **Step 3: Após escolha do usuário, inicializar `shadcn/ui` e configurar tokens semânticos, fontes e dark/light mode (se escolhido) em `src/app/globals.css` e `src/app/layout.tsx`**
- [ ] **Step 4: Rodar `pnpm typecheck` — esperado: PASS**

---

### Task 8: Estado da Aplicação + Gestão de Semestres, Calendário e Feriados (`RF01`, `RF09`, `RF10`)

**Files:**
- Create: `src/hooks/use-quorum.tsx`
- Create: `src/components/app/semester-bar.tsx`
- Create: `src/components/app/semester-dialog.tsx`
- Create: `src/components/app/holidays-dialog.tsx`
- Create: `src/components/app/data-actions.tsx`

**Interfaces:**
- Consumes: `src/core/*`, `src/repositories/runtime.ts`, `src/components/ui/*`
- Produces:
  - `QuorumProvider` e `useQuorum()` expondo `semesters`, `activeSemester`, `subjects`, `absencesBySubject`, `variablesBySubject`, `runtimeTarget`, `isLoading` e ações assíncronas (`saveSemester`, `selectSemester`, `deleteSemester`, `saveSubject`, `deleteSubject`, `saveAbsence`, `deleteAbsence`, `saveVariable`, `deleteVariable`, `loadDemoData`, `exportBackup`, `importBackup`).

- [ ] **Step 1: Implementar `QuorumProvider` (`src/hooks/use-quorum.tsx`)** com carregamento inicial via `getRepository()`, validação via `src/core/validation.ts` e refresh reativo após mutações.
- [ ] **Step 2: Implementar `semester-bar.tsx`, `semester-dialog.tsx` (com `startDate`, `endDate`, importação automática de feriados BR) e `holidays-dialog.tsx` (listar, remover feriado nacional com aula, adicionar feriado municipal/recesso customizado).**
- [ ] **Step 3: Implementar `data-actions.tsx`** com botão **Modo Demonstração** (confirmação via `AlertDialog` quando já houver dados, recomendando exportar backup antes), **Exportar JSON** (download local de `quorum-backup-YYYY-MM-DD.json`) e **Importar JSON** (validação estrita via `parseBackupJson` com feedback de erro claro via toast/alert).
- [ ] **Step 4: Rodar `pnpm typecheck` — esperado: PASS**

---

### Task 9: Grade Semanal, CRUD de Disciplinas e Controle de Faltas (`RF02`, `RF03`, `RF04`)

**Files:**
- Create: `src/components/app/weekly-schedule.tsx`
- Create: `src/components/app/subject-dialog.tsx`
- Create: `src/components/app/subject-card.tsx`
- Create: `src/components/app/absence-panel.tsx`

**Interfaces:**
- Consumes: `useQuorum()`, `calculateAttendance`, `computeCalendarWorkload`, `inspectAbsenceDate`, `src/components/ui/*`
- Produces: visão semanal do semestre, modal de cadastro/edição de disciplina (modo `calendar` com seletor de dias da semana + aulas/dia e preview instantâneo de aulas descontando feriados; modo `manual` com `totalHours` + `hoursPerClass`), card resumo com indicador visual `Seguro`/`Atenção`/`Reprovado` e painel de histórico/lançamento de faltas com pré-preenchimento por dia da semana e aviso não-bloqueante de feriado/dia fora da grade.

- [ ] **Step 1: Implementar `subject-dialog.tsx`** com alternância `Calendário do Semestre` vs `Carga Horária Manual`, seletor de grade semanal (Seg–Sáb + nº de aulas por dia) e prévia em tempo real de `totalClasses` / `totalHours` / feriados descontados.
- [ ] **Step 2: Implementar `weekly-schedule.tsx`** exibindo a semana consolidada do aluno (disciplinas e quantidade de aulas/horas por dia da semana).
- [ ] **Step 3: Implementar `subject-card.tsx` e `absence-panel.tsx`** exibindo presença %, aulas/horas perdidas, aulas inteiras restantes, alerta de `exceededTotalHours`, histórico editável/excluível de faltas e pré-preenchimento via `inspectAbsenceDate`.
- [ ] **Step 4: Rodar `pnpm typecheck` — esperado: PASS**

---

### Task 10: Motor de Notas UI, Editor de Fórmula Livre, Simulador de Meta e Página `/app` (`RF05`–`RF08`, `RF11`)

**Files:**
- Create: `src/components/app/grades-panel.tsx`
- Create: `src/components/app/formula-editor.tsx`
- Create: `src/components/app/simulator-card.tsx`
- Create: `src/components/app/subject-detail.tsx`
- Create: `src/app/app/page.tsx`

**Interfaces:**
- Consumes: `useQuorum()`, `calculateGrades`, `simulateGoal`, `parseFormula`, `src/components/app/*`
- Produces: rota `/app` completa e responsiva, com empty states acionáveis (criar primeiro semestre ou carregar Modo Demonstração), alternância entre disciplinas, painel de variáveis de avaliação (lançada/pendente), alternância Modo Guiado (`aritmética` / `ponderada`) vs Modo Fórmula Livre com validação sintática ao vivo + chips clicáveis de variáveis/funções (`avg`, `min`, `max`, `clamp`) e card do **Simulador de Meta** (nota necessária, *Já aprovado* ou *Matematicamente impossível*).

- [ ] **Step 1: Implementar `formula-editor.tsx`** com validação ao vivo via `parseFormula`, exibição exata da posição do erro e inserção rápida de variáveis cadastradas e funções suportadas.
- [ ] **Step 2: Implementar `grades-panel.tsx` e `simulator-card.tsx`** exibindo nota garantida (pendentes = 0), potencial máximo (pendentes = max), média parcial das lançadas (no Modo Guiado) e resultado do `simulateGoal`.
- [ ] **Step 3: Montar `subject-detail.tsx` e `src/app/app/page.tsx`** integrando barra de semestre, KPIs gerais do semestre, grade semanal, grid de disciplinas, detalhe (abas Faltas / Notas), badge discreto indicando runtime ativo (`Web · IndexedDB` vs `Desktop · SQLite`) e empty states.
- [ ] **Step 4: Rodar `pnpm typecheck` — esperado: PASS**

---

### Task 11: Landing Page (`/`) + Verificação do Static Export (`RF12`)

**Files:**
- Create: `src/components/landing/navbar.tsx`
- Create: `src/components/landing/hero.tsx`
- Create: `src/components/landing/features.tsx`
- Create: `src/components/landing/formula-showcase.tsx`
- Create: `src/components/landing/download-section.tsx`
- Create: `src/app/page.tsx`

**Interfaces:**
- Consumes: `assets/icon.svg`, `src/core/formula/index.ts` (para demonstração interativa real na Landing Page!), `process.env.NEXT_PUBLIC_DOWNLOAD_URL`
- Produces: rota `/` estática apresentando o Quorum, demonstração interativa do parser seguro, seção de download Desktop (`NEXT_PUBLIC_DOWNLOAD_URL` com fallback informativo para build local quando ausente) e CTA principal **"Testar versão Web"** apontando para `/app`.

- [ ] **Step 1: Implementar seções da Landing Page conforme a direção visual aprovada na Task 7**
- [ ] **Step 2: Montar `src/app/page.tsx`**
- [ ] **Step 3: Verificar build estático completo:**
  - Rodar `pnpm test`, `pnpm typecheck`, `pnpm build`.
  - Confirmar existência de `out/index.html` e `out/app/index.html` sem erros de exportação estática.
- [ ] **Step 4: Atualizar `DEVLOG.md` com os resultados reais do Marco 3 (incluindo a escolha visual do usuário) e aguardar aprovação para o commit `feat(ui): add design system, landing page and local-first web app`**

---

## Marco 4 — Backend Rust/Tauri + SQLite + Adapter Desktop + `cargo test`

> **Pré-requisito de ambiente:** Visual Studio 2022 C++ Build Tools instalado em `D:\VSBuildTools` (verificado antes de iniciar `cargo test`).
> **Gate do Marco 4:** rodar `cargo test --manifest-path src-tauri/Cargo.toml` e `pnpm test`, atualizar `DEVLOG.md` e aguardar aprovação do usuário antes do commit e do Marco 5.

### Task 12: Backend Rust/SQLite, Tauri v2 Commands e `TauriSqliteRepository` (`RF11`)

**Files:**
- Create: `src-tauri/Cargo.toml`, `src-tauri/build.rs`, `src-tauri/tauri.conf.json`, `src-tauri/capabilities/default.json`
- Create: `src-tauri/icons/*` (gerados a partir de `assets/icon.svg`)
- Create: `src-tauri/src/models.rs`
- Create: `src-tauri/src/db.rs`
- Create: `src-tauri/src/commands.rs`
- Create: `src-tauri/src/lib.rs`
- Create: `src-tauri/src/main.rs`
- Create: `src/repositories/tauri.ts`
- Modify: `src/repositories/runtime.ts`
- Test: `src-tauri/src/db.rs` (`#[cfg(test)] mod tests`) e `src/repositories/__tests__/tauri.test.ts`

**Interfaces:**
- Consumes: contrato JSON exato de `src/core/types.ts` (camelCase via `#[serde(rename_all = "camelCase")]`) e `src/repositories/types.ts`
- Produces:
  - Comandos Tauri (`#[tauri::command]`): `list_semesters`, `save_semester`, `set_active_semester`, `delete_semester`, `list_subjects_by_semester`, `get_subject`, `save_subject`, `delete_subject`, `list_absences_by_subject`, `save_absence`, `delete_absence`, `list_grade_variables_by_subject`, `save_grade_variable`, `delete_grade_variable`, `export_all`, `import_all`, `clear_all`.
  - `createTauriSqliteRepository(invokeFn?): QuorumRepository` em `src/repositories/tauri.ts`.

- [ ] **Step 1: Verificar toolchain MSVC + instalar `@tauri-apps/api` e `@tauri-apps/cli` (`pnpm add @tauri-apps/api && pnpm add -D @tauri-apps/cli`)**
- [ ] **Step 2: Criar `src-tauri/Cargo.toml`, `build.rs`, `tauri.conf.json` (`frontendDist: "../out"`, `devUrl: "http://localhost:3000"`, janela inicial abrindo `/app` no Desktop!), `capabilities/default.json` e ícones derivados de `assets/icon.svg`**
- [ ] **Step 3: Implementar `src-tauri/src/models.rs` e `src-tauri/src/db.rs` com testes `#[cfg(test)]` cobrindo:**
  - Criação de schema com `PRAGMA foreign_keys = ON;` (`semesters`, `semester_holidays`, `subjects`, `subject_schedule`, `absences`, `grade_variables`).
  - CRUD completo preservando `holidays` e `schedule`.
  - `set_active_semester` atômico.
  - **Review Focus #4:** `delete_semester` e `delete_subject` removem em cascata todos os filhos (`0` registros órfãos nas tabelas filhas).
  - **Review Focus #5:** `import_all` em transação única (`BEGIN IMMEDIATE ... COMMIT`) — erro de FK no meio da importação executa rollback preservando o estado anterior intacto; `export_all` devolve `BackupPayloadV1` idêntico.
- [ ] **Step 4: Rodar `cargo test --manifest-path src-tauri/Cargo.toml` — esperado: 100% PASS**
- [ ] **Step 5: Implementar `src-tauri/src/commands.rs`, `lib.rs`, `main.rs`, `src/repositories/tauri.ts` (e conectar em `src/repositories/runtime.ts`) + teste unitário `src/repositories/__tests__/tauri.test.ts` (mockando `invoke` e validando payload/nomes de comando e pré-validação em `importAll`)**
- [ ] **Step 6: Rodar `pnpm test`, `pnpm typecheck` e `cargo test --manifest-path src-tauri/Cargo.toml` — esperado: 100% PASS**
- [ ] **Step 7: Atualizar `DEVLOG.md` com os resultados reais do Marco 4 e aguardar aprovação do usuário para o commit `feat(desktop): add Tauri v2 Rust SQLite backend and desktop adapter`**

---

## Marco 5 — Builds Finais, Verificação E2E, `README.md` e Revisão para `relatorio.tex`

### Task 13: Verificação Ponta a Ponta, Builds (Static Export + Tauri), `README.md` e Consolidação de Evidências (`RNF06`, `RF12`)

**Files:**
- Modify: `README.md`
- Modify: `DEVLOG.md`

**Interfaces:**
- Consumes: aplicação completa (Web + Desktop), todas as suites de teste (`Vitest` + `cargo test`)
- Produces: builds verificados (`out/` + binário/instalador Tauri Windows), `README.md` 100% reprodutível com roteiro de demonstração mapeado aos `RF01`–`RF12`, e tabela final de evidências de teste (`T01`..`Txx`) e notas éticas em `DEVLOG.md` prontas para `docs/relatorio.tex`.

- [ ] **Step 1: Rodar todas as verificações automatizadas limpas:**
  - `pnpm test`
  - `pnpm typecheck`
  - `pnpm build` (confirmar Static Export limpo em `out/`)
  - `cargo test --manifest-path src-tauri/Cargo.toml`
  - `pnpm tauri build` (verificar compilação release/instalador Windows em `src-tauri/target/release/`)
- [ ] **Step 2: Verificação funcional ponta a ponta (roteiro cobrindo `RF01`–`RF12`):**
  - Abrir build estático (`/` → clicar "Testar versão Web" → `/app`), testar seed de demonstração, calendário/feriados, grade semanal, faltas, fórmulas válidas e inválidas, simulador de meta e backup/restore JSON.
  - Conferir inexistência de credenciais/tokens, `eval`/`new Function` (`Select-String` no `src/`) e arquivos temporários ignorados pelo Git.
- [ ] **Step 3: Reescrever `README.md`** com descrição do Quorum, arquitetura Adapter/Repository, requisitos de ambiente, comandos exatos de instalação/execução/testes/build (Web e Desktop) e roteiro curto de demonstração por `RF`.
- [ ] **Step 4: Consolidar `DEVLOG.md`** com tabela final de testes (`T01`–`Txx` mapeados a `RF01`–`RF12`, estado inicial, ação, esperado vs observado), decisões, dificuldades reais, limitações conhecidas e insumos específicos para a discussão ética de `docs/relatorio.tex` (Seção 12).
- [ ] **Step 5: Apresentar resultados reais ao usuário e aguardar aprovação para o commit final `docs: finalize reproducible README and DEVLOG evidence`**
