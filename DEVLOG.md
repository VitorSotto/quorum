# DEVLOG.md — Quorum

> Registro cronológico, factual e auditável do processo de desenvolvimento do **Quorum**, alinhado às seções de [docs/relatorio.tex](docs/relatorio.tex) (*Trabalho T3 — Aplicações de IA Generativa 1004767, UFSCar 2026/2*).  
> **Regra de integridade:** nenhum prompt, bug, refinamento ou resultado de teste é inventado; apenas eventos e execuções reais são registrados aqui.

---

## Ambiente e Ferramentas Verificadas

| Ferramenta / Runtime | Versão Observada | Uso no Projeto |
|---|---|---|
| SO | Windows (x64) | Desenvolvimento local e build Tauri Desktop |
| Node.js | `v26.13.1` | Runtime JS/TS, build Next.js e testes Vitest |
| npm / pnpm | `npm 12.2.3` / `pnpm 12.29.0` | Gerenciamento de pacotes (`pnpm` instalado com `--allow-scripts=pnpm`) |
| Rust (`rustc` / `cargo`) | `1.100.1` (`stable-x86_64-pc-windows-msvc`) | Backend Desktop Tauri v2, SQLite (`rusqlite`) e `cargo test` |
| WebView2 Runtime | `159.0.4402.55` | Engine de janela nativa do Tauri no Windows |
| MSVC C++ Build Tools | Instalado (`D:\VS\BuildTools`) | Linkagem nativa Rust/Tauri (`stable-x86_64-pc-windows-msvc`) verificada em `cargo test` |

---

## Fase 1 — Referências, Setup Git, Especificação e `PROJETO.md`

### Entregas Realizadas
- Leitura integral de [docs/descrição.pdf](docs/descri%C3%A7%C3%A3o.pdf) e [docs/relatorio.tex](docs/relatorio.tex).
- Criação de [.gitignore](.gitignore) cobrindo Node/Next.js, Rust/Tauri, SQLite (`*.db`, `*.sqlite*`), `.env*` e auxiliares LaTeX.
- Instalação local de `pnpm 12.29.0` e toolchain Rust (`rustc`/`cargo 1.100.1`).
- Redação e revisão técnica (*builder-check*) de [PROJETO.md](PROJETO.md) com `RF01`–`RF12`, `RNF01`–`RNF06`, gramática EBNF do parser seguro, algoritmo do simulador de meta, matriz de erros/fronteira, contrato `QuorumRepository` e schema SQLite.

### Decisões Arquiteturais e Refinamentos Reais
1. **Arquitetura Adapter/Repository em repositório único:** escolhida a opção de repositório único Next.js (`output: "export"`) + `src-tauri/` com comandos Rust tipados sobre `rusqlite`, descartando monorepo (overhead desnecessário para UI única compartilhada) e `tauri-plugin-sql` (que espalharia SQL no frontend e dificultaria testes nativos com `cargo test`).
2. **Revisão técnica (*builder-check*) sobre `PROJETO.md`:** identificou 3 lacunas potenciais antes do planejamento, resolvidas e aprovadas pelo usuário:
   - `RF09` (Modo Demonstração): substituição atômica via `importAll` com confirmação explícita quando houver dados existentes.
   - `RF12` / Marco 5: build local Windows via Tauri + verificação do Static Export (`out/`) pronto para Vercel; botão de download via `NEXT_PUBLIC_DOWNLOAD_URL` com fallback informativo.
   - `docs/relatorio.tex`: geração e validação de todos os artefatos-fonte (`PROJETO.md`, `DEVLOG.md`, `README.md`, testes e saídas), deixando o preenchimento final do `.tex` (nomes/RAs) sob demanda.
3. **Refinamento humano crítico na regra de faltas e calendário (intervenção do usuário):**
   - *Problema apontado pelo usuário:* o modelo inicial por contador simples de `totalAulas` não refletia que universitários faltam **aulas/dias inteiros** (ex.: `2h` por aula ou `2` aulas de `2h` = `4h` no dia) e que a quantidade real de aulas no semestre depende da data de início/fim, da grade semanal e dos feriados.
   - *Refinamento aplicado em `PROJETO.md`:* introdução de `startDate`/`endDate` e `holidays` (feriados nacionais brasileiros calculados localmente via algoritmo de Páscoa + feriados/recessos customizáveis) no `Semester`, grade semanal (`schedule`: `weekday` + `classesCount`) e `workloadMode` (`calendar` | `manual`) no `Subject`, com cálculo exato de `remainingClasses` (aulas inteiras restantes) e pré-preenchimento/alerta de feriado ao lançar faltas.
4. **Gate de UI/UX antes do Marco 3 (solicitação explícita do usuário):** registrado em `PROJETO.md` que múltiplas propostas visuais e de layout (`ui-ux-pro-max-skill`) devem ser apresentadas e aprovadas pelo usuário antes de instalar/configurar `shadcn/ui` e codar a interface.
5. **Diagnóstico de ambiente (MSVC Build Tools no Windows):**
   - Tentativa sem elevação retornou código `1602` (`ERROR_INSTALL_USEREXIT` — UAC).
   - Tentativa elevada retornou código `2147942512` (`0x80070070` = `ERROR_DISK_FULL`): unidade `C:` possuía apenas `6,15 GB` livres, enquanto `D:` possuía `903 GB`.
   - Solução verificada na documentação oficial Microsoft Learn: instalar em `D:\VSBuildTools` com `--nocache --installPath --path cache=... --path shared=...`.

---

## Fase 2 — Plano de Implementação Incremental

- Plano completo estruturado em [docs/superpowers/plans/2026-12-17-quorum-implementation.md](docs/superpowers/plans/2026-12-17-quorum-implementation.md) com 5 marcos e 13 tarefas em TDD, incluindo 5 casos de fronteira em *Review Focus* (fuso horário em datas `YYYY-MM-DD`, vírgula decimal brasileira em fórmulas, platôs planos em `max`/`clamp` no simulador, exclusão em cascata entre IndexedDB e SQLite, e atomicidade/validação na importação JSON).
- Estratégia de execução aprovada pelo usuário: **Native** (execução incremental marco a marco com TDD, validação real e revisão ao final).
- Commit do plano: `a611469` (`docs: add incremental implementation plan`).

---

## Fase 3 — Execução Incremental (TDD)

### Marco 1 — Core/Domínio, Calendário/Feriados, Parser Seguro, Simulador e Backup

#### Arquivos Produzidos
- Configuração do workspace: `package.json`, `pnpm-workspace.yaml`, `tsconfig.json`, `vitest.config.ts`, `next.config.ts` (`output: "export"`, `trailingSlash: true`, `images: { unoptimized: true }`), `postcss.config.mjs`.
- Domínio puro (`src/core/`): `types.ts`, `validation.ts`, `calendar.ts`, `attendance.ts`, `formula/{lexer,parser,evaluator,index}.ts`, `grades.ts`, `simulator.ts`, `backup.ts`, `seed.ts`.
- Suites Vitest (`src/core/__tests__/`): `validation.test.ts` (17), `calendar.test.ts` (7), `attendance.test.ts` (5), `formula.test.ts` (11), `grades.test.ts` (5), `simulator.test.ts` (5), `backup.test.ts` (4).

#### Ocorrências Reais e Ajustes Técnicos
1. **`pnpm v12` `ERR_PNPM_IGNORED_BUILDS`:** ao rodar `pnpm install`, o `pnpm 12.29.0` bloqueou o script de build do `esbuild@0.28.2` e informou que o campo `pnpm` em `package.json` não é mais lido nessa versão. *Correção:* criado `pnpm-workspace.yaml` com `allowBuilds` (`esbuild`, `sharp`, `@tailwindcss/oxide`); lockfile verificado limpo.
2. **Type-checking (`tsc --noEmit`) em `src/core/seed.ts`:** o compilador acusou `TS2322` porque `[...holidays, { ..., source: "custom" }].sort(...)` ampliou o literal `"custom"` para `string`. *Correção:* anotado `source: "custom" as const`; reexecutados `pnpm test` e `pnpm typecheck` com zero erros.
3. **Verificação de segurança (`RNF01`):** `Select-String` sobre `src/core/*.ts` e `src/core/formula/*.ts` confirmou **0 ocorrências** de `eval(` ou `new Function`.

#### Resultado Real da Validação (Marco 1)
- `pnpm test` (`vitest run`): **7 arquivos passaram, 54/54 testes passaram** (`1.24s`).
- `pnpm typecheck` (`tsc --noEmit`): **0 erros**.
- Commit: `f63cc4c` (`feat(core): implement domain, calendar, safe formula parser, simulator and backup`).

### Marco 2 — Repositório Web (IndexedDB), Seed e Import/Export

#### Arquivos Produzidos
- Dependências adicionadas: `idb@8.0.4` e `fake-indexeddb@6.2.9` (dev).
- Camada de repositório (`src/repositories/`): `types.ts` (contrato `QuorumRepository`), `indexeddb.ts` (`createIndexedDbRepository` com 4 object stores e transações `readwrite` atômicas), `runtime.ts` (`detectRuntime`, `getRepository`, `registerTauriRepositoryFactory`).
- Suite de integração (`src/repositories/__tests__/indexeddb.test.ts`): 6 testes cobrindo CRUD completo, `setActiveSemester`, exclusão em cascata com promoção automática do semestre ativo restante, round-trip `exportAll`/`clearAll`/`importAll`, rejeição atômica de backup inválido sem perda dos dados atuais e `detectRuntime()`.

#### Resultado Real da Validação (Marco 2)
- `pnpm test` (`vitest run`): **8 arquivos passaram, 60/60 testes passaram** (`1.06s`; `indexeddb.test.ts` 6/6 em `40ms`).
- `pnpm typecheck` (`tsc --noEmit`): **0 erros**.
- Commit: `fe466ba` (`feat(repo): add QuorumRepository contract and IndexedDB adapter`).

### Marco 3 — Design System (`ui-ux-pro-max` + `shadcn/ui`), Landing Page e App Web

#### Ideação Visual e Escolha do Usuário
- Consultas locais ao motor `ui-ux-pro-max` (`--design-system`, `--domain style`, `--domain typography`) geraram 3 direções distintas apresentadas em prévia visual interativa (*Editorial Acadêmico*, *Bento Moderno* e *Obsidian Precision*).
- Escolha explícita do usuário: **Opção B — Bento Moderno ("Campus Modular") com alternância Claro / Escuro**, documentada em [design-system/quorum/MASTER.md](design-system/quorum/MASTER.md).

#### Arquivos Produzidos
- Design System e Tema: `components.json` (`base-nova`, `lucide`), `src/app/globals.css` (tokens semânticos Claro/Escuro incluindo `--status-safe`/`--status-warn`/`--status-danger`), `src/app/layout.tsx` (`Outfit` + `Work Sans` + `Fira Code` via `next/font/google`, script anti-FOUC, `ThemeProvider`, `TooltipProvider`, `Toaster`), `src/components/theme-provider.tsx`, `src/components/theme-toggle.tsx`, `src/components/brand-mark.tsx`.
- Componentes `shadcn/ui` instalados via CLI (`pnpm dlx shadcn@latest`): 21 componentes em `src/components/ui/`.
- Aplicação Web (`/app`): `src/hooks/use-quorum.tsx`, `src/components/app/{semester-dialog,holidays-dialog,data-actions,subject-dialog,weekly-schedule,subject-card,status-badge,absence-panel,formula-editor,simulator-card,grades-panel,subject-detail}.tsx`, `src/app/app/page.tsx`.
- Landing Page (`/`): `src/components/landing/formula-showcase.tsx` (demonstração interativa real do parser seguro), `src/app/page.tsx`.

#### Ocorrências Reais e Ajustes Técnicos
1. **Revisão pós-geração do `shadcn@4.24.1`:** a inspeção manual dos arquivos recém-gerados em `src/components/ui/` identificou dois problemas antes do build: (a) os arquivos foram gerados com `import { cn } from "cn"` em vez de `"@/lib/utils"`; (b) `sonner.tsx` importava `useTheme` de `next-themes`. *Correção:* substituído `from "cn"` por `from "@/lib/utils"` em todos os componentes de `src/components/ui/` e conectado `sonner.tsx` ao `useTheme` de `@/components/theme-provider`.
2. **Primitivos Base UI (`base-nova`):** todos os triggers customizados (`AlertDialogTrigger`, `SheetTrigger`, `Button` com `Link`) foram compostos com prop `render={<... />}` em vez de `asChild`, conforme a API do `@base-ui/react`.

3. **Auditoria completa de código e UI (16 correções aplicadas antes do commit do Marco 3):**
   - *Bugs críticos corrigidos:* rótulos explícitos (`items` + `<SelectValue>{label}</SelectValue>`) nos 3 `<Select>` do `@base-ui/react` (que exibiam IDs crus `demo-sem-2026-2` / `formula`); largura `sm:max-w-lg` + `flex-wrap` no `AlertDialog` do Modo Demonstração (cujos 3 botões vazavam para fora do card); remoção de `[semester, subject]` das dependências do `useEffect` em `AbsencePanel` (que resetava o formulário a cada `refresh()`); validação em `validateSubject` (TDD RED→GREEN) barrando disciplinas em modo `calendar` com `0` aulas no período + proteção em `SemesterDialog` ao remover datas; `nativeButton={false}` nos botões-âncora Base UI da Landing Page.
   - *Layout, UX e higiene corrigidos:* uso do slot `CardAction` do `CardHeader` e centralização do empty state; header/footer fixos e grade de 3 colunas no `SubjectDialog`; `w-fit` no `AttendanceStatusBadge`; tokens dedicados `--highlight-*` eliminando glare no Dark Mode; código da disciplina movido para subtítulo no `SubjectCard`; aviso `isOutsideSemester` estilizado com `--status-warn-*` no `AbsencePanel`; edição rápida inline de notas + coluna `Peso` condicional ao modo ponderado + inserção na posição do cursor no `FormulaEditor`; pluralização em português (`plural()`) e tradução de `sr-only` (`Fechar`); tratamento de erro em `useQuorum.refresh()` + `Exportar` desabilitado quando vazio; remoção de 4 componentes `shadcn/ui` não utilizados (`dropdown-menu`, `progress`, `toggle`, `toggle-group`).

#### Resultado Real da Validação (Marco 3 — pós-auditoria)
- `pnpm test` (`vitest run`): **8 arquivos passaram, 60/60 testes passaram** (`1.09s`, incluindo teste TDD de validação de calendário 100% coberto por feriados).
- `pnpm typecheck` (`tsc --noEmit`): **0 erros**.
- `pnpm build` (`next build` 15.5.31, Static Export): **compilado em `9.5s`**, `5/5` páginas estáticas geradas, `2/2` rotas exportadas (`out/index.html` e `out/app/index.html`; `/` `133 kB`, `/app` `225 kB`).
- Verificação visual em browser real sobre `out/`: `0` erros de console, `Select` exibindo `"2026/2"` e `"Modo Fórmula Livre (Parser Seguro)"`, `SubjectDialog` com footer fixo, `AlertDialog` sem overflow, `Simulador de Meta` sem glare no Dark Mode.
- Auditoria `RNF01`: `Select-String` em `src/**/*.{ts,tsx}` confirmou **0 chamadas** de `eval()` ou `new Function()` no código.
- Commit: `2804d77` (`feat(ui): add Bento Moderno design system, landing page and local-first web app`).

### Marco 4 — Backend Desktop Rust/Tauri v2, SQLite e Adapter Desktop

#### Ambiente (Resolução Final do MSVC Build Tools)
- Tentativa com `--installPath D:\VSBuildTools --path cache=D:\VSBuildTools\Cache` retornou código de saída `1` (o instalador VS não permite sobreposição entre pasta raiz e cache).
- *Correção aplicada pelo usuário:* instalação em 3 pastas irmãs (`D:\VS\BuildTools`, `D:\VS\Cache`, `D:\VS\Shared`), verificada via `vswhere.exe`.

#### Arquivos Produzidos
- Dependências adicionadas: `@tauri-apps/api@2.13.0` e `@tauri-apps/cli@2.13.1` (dev), script `"tauri": "tauri"` em `package.json`.
- Backend Rust/Tauri (`src-tauri/`): `Cargo.toml`, `Cargo.lock`, `build.rs`, `tauri.conf.json` (`frontendDist: "../out"`, janela desktop abrindo `/app/`), `capabilities/default.json` (princípio do menor privilégio: apenas `core:default`), ícones multi-resolução gerados a partir de `assets/icon.svg` via `pnpm tauri icon assets/icon.svg`, `src/models.rs`, `src/db.rs` (schema SQLite com `PRAGMA foreign_keys = ON`, `ON DELETE CASCADE`, transações `Immediate` e 5 testes unitários em memória), `src/commands.rs`, `src/lib.rs`, `src/main.rs`.
- Adapter TypeScript: `src/repositories/tauri.ts` (`createTauriSqliteRepository`), integração automática de `detectRuntime() === "tauri"` em `src/repositories/runtime.ts`, e testes unitários em `src/repositories/__tests__/tauri.test.ts`.

#### Resultado Real da Validação (Marco 4)
- `cargo test --manifest-path src-tauri/Cargo.toml`: **5/5 testes Rust passaram** (`0.01s`; compilação inicial com `rusqlite` bundled em `3m 13s`, 0 warnings).
- `pnpm typecheck` (`tsc --noEmit`): **0 erros**.
- `pnpm test` (`vitest run`): **9 arquivos passaram, 62/62 testes passaram** (`3.24s`).
- `pnpm build` (`next build` 15.5.31, Static Export): **compilado em `26.6s`**, `5/5` páginas estáticas, `2/2` rotas exportadas (`/` `133 kB`, `/app` `225 kB`) sem quebrar o modo Web após inclusão de `@tauri-apps/api`.
- Commit: `17a744d` (`feat(desktop): add Tauri v2 Rust SQLite backend and desktop adapter`).

### Marco 5 — Revisão Completa da Branch, Builds Finais, `README.md` e Fechamento para `relatorio.tex`

#### Revisão Técnica de Ponta a Ponta (`a611469..17a744d`) e Correções em TDD
Uma revisão independente da branch inteira (leitura de `src/core/`, `src/repositories/`, `src-tauri/src/` e UI contra `PROJETO.md`) identificou **2 problemas críticos, 7 importantes e melhorias menores**, corrigidos com regressão TDD (RED → GREEN):
1. **Crítico #1 — Validação de backup em arrays aninhados (`src/core/backup.ts`, `src/core/validation.ts`):** elementos malformados como `holidays: [null]` ou `schedule: [null]` lançavam `TypeError` em vez de retornar `INVALID_BACKUP_SCHEMA`; `gradingMode`, `totalHours` (em modo calendário), `sortOrder` inteiro, strings opcionais e unicidade de semestre ativo também não eram verificados. *Correção:* guardas de tipo completas e testes de regressão em `backup.test.ts`.
2. **Crítico #2 — Coerção silenciosa de `totalHours = 0` (`src/components/app/subject-dialog.tsx`):** `Number(totalHours) || 60` transformava `0` em `60` no modo manual, contornando `validateSubject`. *Correção:* propagação direta de `Number(totalHours)` no modo manual.
3. **Importantes corrigidos:**
   - `simulateGoal` (`src/core/simulator.ts`): retorna `UNKNOWN_VARIABLE` quando a fórmula referencia variável não cadastrada (em vez de `sem_pendentes`).
   - `parseFormula` (`src/core/formula/parser.ts`): contagem de profundidade ajustada para incrementar apenas em reentrância recursiva (unário, parênteses e argumentos de função), preservando o limite real de `MAX_AST_DEPTH = 32` (antes atingido com 8 parênteses).
   - Proteção contra `__proto__` / `constructor` / `prototype` em `validateGradeVariable` + mapas `Object.create(null)` em `grades.ts`, `simulator.ts` e `formula-editor.tsx`.
   - Consistência e atomicidade em `IndexedDbRepository` e `Database` (Rust SQLite): `saveSemester`/`save_semester` com `isActive: true` desativa outros semestres na mesma transação; `setActiveSemester`/`set_active_semester` ignora IDs inexistentes sem desativar o semestre ativo; `Database::export_all` unificado sob uma única transação `Deferred`.
   - `useQuorum` (`src/hooks/use-quorum.tsx`): contador monotônico `refreshSeqRef` evitando sobrescrita fora de ordem + tratamento uniforme de erros de persistência via `toast.error`.
   - `DataActions` (`src/components/app/data-actions.tsx`): `<a>` montado no DOM e `URL.revokeObjectURL` adiado (`1000ms`) para compatibilidade com WebView2/Safari.
   - `src-tauri/tauri.conf.json`: CSP local restritiva ativada no lugar de `"csp": null` (`default-src 'self'`, `connect-src 'self' ipc: http://ipc.localhost`).
4. **Melhorias menores aplicadas:** ordenação acentuada `localeCompare("pt-BR")` no `TauriSqliteRepository`; `sortOrder` por `max + 1` e reset completo ao cancelar/excluir em `GradesPanel`/`AbsencePanel`; `isValidIsoDate` em `AbsencePanel`; contraste WCAG AA (`--highlight-surface: #047857`, >5.4:1); suporte a teclado (`role="button"`, `tabIndex`, `Enter`/`Space`) no card de Meta Prioritária; ocultação do link `/` da Landing Page no runtime Desktop; remoção da dependência não utilizada `next-themes`.

#### Builds Finais Verificados (Marco 5)
- **Next.js Static Export (`pnpm build`):** compilado em **`3.9s`**, `5/5` páginas estáticas, `2/2` rotas exportadas (`out/index.html` e `out/app/index.html`; `/` `133 kB`, `/app` `226 kB`).
- **Tauri v2 Release Build (`pnpm tauri build` com `CARGO_TARGET_DIR=D:\quorum-cargo-target`):** compilação release otimizada em **`2m 31s`**, gerando:
  - Executável: `D:\quorum-cargo-target\release\quorum.exe`
  - Instalador MSI: `D:\quorum-cargo-target\release\bundle\msi\Quorum_0.1.0_x64_en-US.msi` (`4.23 MiB`)
  - Instalador NSIS: `D:\quorum-cargo-target\release\bundle\nsis\Quorum_0.1.0_x64-setup.exe` (`3.16 MiB`)
- **Auditoria de segurança e higiene (`RNF01`, `RNF02`):** `Select-String` sobre `src/` e `src-tauri/src/` confirmou **0 chamadas** a `eval()`/`new Function()` e **0 credenciais/tokens**; `.gitignore` validado ignorando `node_modules/`, `.next/`, `out/`, `src-tauri/target/`, `*.db`, `*.sqlite*`, `.env*` e auxiliares LaTeX.
- **Documentação:** [README.md](README.md) reescrito com arquitetura, pré-requisitos, comandos reprodutíveis (Web e Desktop) e roteiro de demonstração por `RF01`–`RF12`.

#### Auditoria do Executável Desktop (`quorum.exe`) e Polimentos Pós-Build
- Auditoria estática PE (`dumpbin /dependents`) confirmou binário autocontido (`10,71 MB`) sem dependência externa de `sqlite3.dll` nem `VCRUNTIME140.dll`.
- Auditoria ao vivo sobre `quorum.exe` via WebView2 CDP confirmou abertura direta em `http://tauri.localhost/app/`, CSP local com hashes SHA-256 automáticos, `0` erros de console/CSP/rede, `0` requisições externas, 3 fontes locais carregadas, IPC nativo contra SQLite real, alternância Claro/Escuro, `F5`/`reload` funcional e download de backup JSON gravando em `%USERPROFILE%\Downloads`.
- **3 polimentos aplicados após auditoria:**
  1. `src-tauri/src/db.rs`: `PRAGMA busy_timeout = 5000` (em `init`) e `PRAGMA journal_mode = WAL` (em `Database::open`), protegendo contra `SQLITE_BUSY` em múltiplas instâncias + teste unitário `pragmas_enable_foreign_keys_and_busy_timeout` (**6/6 testes Rust passaram**).
  2. `src-tauri/tauri.conf.json`: localização PT-BR dos instaladores Windows (`wix.language: "pt-BR"`, `nsis.languages: ["PortugueseBR"]`), gerando `Quorum_0.1.0_x64_pt-BR.msi` (`4.24 MiB`) e `Quorum_0.1.0_x64-setup.exe` (`3.16 MiB`).
  3. `src/components/app/data-actions.tsx`: toast de exportação no runtime Desktop informando explicitamente *"Backup JSON salvo na pasta Downloads."*

#### Evoluções Pós-Marco 5 (Simulador Multi-Pendentes, CI/Release Multi-SO e Deploy Vercel)
- **Simulador de Meta para múltiplas avaliações pendentes (`527940b`):** adicionados `simulateMultiGoalUniform` (nota mínima uniforme em todas as pendentes) e `simulateGoalWithHypotheticals` (simulação interativa fixando notas hipotéticas nas demais pendentes) em `src/core/simulator.ts`, com 2 novos testes TDD em `src/core/__tests__/simulator.test.ts` (**66/66 Vitest**) e interface interativa em `src/components/app/simulator-card.tsx`.
- **CI Multi-SO e GitHub Releases (`632fdd6`, tag `v0.1.0`):**
  - `.github/workflows/ci.yml`: executado com sucesso em `#50164307866` (`5m 31s` — TypeScript/Vitest/Static Export + `cargo test` em Ubuntu, macOS e Windows).
  - `.github/workflows/release.yml`: executado com sucesso em `#50164309696` sobre a tag `v0.1.0`, publicando 7 artefatos em `https://github.com/VitorSotto/quorum/releases/tag/v0.1.0`: `Quorum_0.1.0_x64_pt-BR.msi` (`4.25 MiB`), `Quorum_0.1.0_x64-setup.exe` (`3.16 MiB`), `Quorum_0.1.0_aarch64.dmg` (`4.12 MiB`), `Quorum_aarch64.app.tar.gz`, `Quorum_0.1.0_amd64.deb`, `Quorum-0.1.0-1.x86_64.rpm` e `Quorum_0.1.0_amd64.AppImage`.
- **Deploy Contínuo na Vercel (`vercel.json`):** projeto `vitorsottos-projects/quorum` criado, conectado ao GitHub com `NEXT_PUBLIC_DOWNLOAD_URL=https://github.com/VitorSotto/quorum/releases/latest`, publicado e verificado em produção com HTTPS ativo em `https://quorum.vitorsotto.com` (`HTTP 200 OK` em `/`, `/app/` e `/slides/`). Repositório GitHub público com `releases/latest` redirecionando (`302`) para `v0.1.0`.
- **Refinamento da Regra Padrão e Customizável de Faltas (`0f35ec7`):** padronizada a contagem de faltas para **1 aula semanal** (`4h` em disciplinas de `60h` e `2h` em disciplinas de `30h` → em `16` semanas letivas, **máx. 4 faltas** no semestre), adicionando presets configuráveis por disciplina (`standard_60h`, `standard_30h`, `split_60h_2x2h` e `custom`) em `src/core/attendance.ts` e `src/components/app/subject-dialog.tsx`, precisão exata de `maxAllowedHours` (`0,01h`, sem truncar `30h × 25% = 7,5h`), atualização do seed de demonstração (`2026/2` com `60h` padrão, `60h` customizado `2×2h`, manual reprovado e `30h` padrão) e 4 novos testes TDD em `src/core/__tests__/attendance.test.ts` (**70/70 Vitest + 6/6 Rust = 76 testes**).
- **Apresentação Interativa Broadside (`74494a0`, `8095933`, `9e866ff`):** slides em `docs/apresentacao-quorum.html`, `docs/apresentacao-quorum.pdf` e publicados em `https://quorum.vitorsotto.com/slides/`, com paleta oficial do Quorum (`MASTER.md`), numeração superior alinhada (`01`–`14`), URLs clicáveis e Slide 12 minimalista para demonstração ao vivo.
- **Polimentos de UI, Padronização do Seed e Release `v0.1.1` (`18e8591` → `7ee86ff`):**
  - Edição de faltas movida para modal dedicado (`Dialog` **"Editar falta"** em `src/components/app/absence-panel.tsx`);
  - Botão `-` da grade semanal desseleciona o dia ao reduzir de `1` para `0` (`src/components/app/subject-dialog.tsx`);
  - Todas as 4 disciplinas do seed (`src/core/seed.ts`) padronizadas em `4h/aula` e `1 aula/semana`;
  - Todos os seletores de data substituídos por `DatePicker` `shadcn/ui` (`pt-BR`, `src/components/ui/date-picker.tsx`, `calendar.tsx`, `popover.tsx`) e remoção global dos spin buttons nativos em `input[type="number"]` (`src/app/globals.css`);
  - Nova **Release `v0.1.1` (`7ee86ff`)** publicada via GitHub Actions (`#50193304361`, CI `#50193303802` verde nos 3 SOs) com 7 instaladores atualizados (Win `.msi`/`.exe` PT-BR, macOS `.dmg`/`.app.tar.gz`, Linux `.deb`/`.rpm`/`.AppImage`), `quorum.exe` recompilado localmente e `https://github.com/VitorSotto/quorum/releases/latest` apontando para `v0.1.1`.

---

## Evidências de Testes Executados (Rastreabilidade para Seção 9 de `relatorio.tex`)

| ID | RF | Estado inicial e ação | Esperado / Observado | Resultado |
|---|---|---|---|---|
| T01 | RF01/RF02 | Semestre com `endDate < startDate`, feriado duplicado ou disciplina `calendar` sem grade → `validateSemester` / `validateSubject` | Esperado: erros `INVALID_SEMESTER_DATES`, `INVALID_HOLIDAY`, `EMPTY_CALENDAR_WORKLOAD`. Observado: 17/17 casos passaram em `validation.test.ts`. | Passou |
| T02 | RF01/RF02 | Cálculo offline de Páscoa (`2026`–`2028`), feriados nacionais BR em `2026-08-03..2026-12-05`, dia da semana sem drift de fuso e desconto de feriado na carga | Esperado: 5 feriados nacionais no período, `2026-08-03` = segunda (`1`), dia bissexto `2028-02-29` contado, feriado subtraído. Observado: 7/7 casos passaram em `calendar.test.ts`. | Passou |
| T03 | RF03/RF04 | Disciplina `60h` padrão (`1` aula/sem de `4h` em `16` semanas = `64h` → máx. `4` faltas), `30h` padrão (`1` aula/sem de `2h` em `16` semanas = `32h` → máx. `4` faltas), `30h` manual (`7,5h`), `60h`/`2h` customizado (`0`, `6`, `7`, `8`, `35` aulas), presets e validação do seed `2026/2` (todas as 4 disciplinas em `4h/aula` e `1 aula/semana`) | Esperado: `4` faltas em `16` semanas (`60h`/`4h` e `30h`/`2h`) → `75%`/`atencao`, `5ª` falta → `reprovado`; `30h` manual com `1,5h/aula` → `7,5h`/`5` aulas; presets `standard_60h`, `standard_30h`, `split_60h_2x2h` e `custom` inferidos corretamente; seed `4h/1 aula`. Observado: 9/9 casos passaram em `attendance.test.ts` (70/70 Vitest). | Passou |
| T04 | RF07 | Fórmula `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` com `P1=5, SUB=8, P2=7, L1=9, L2=7` | Esperado: `7.60` via Recursive Descent (sem `eval`/`new Function`). Observado: `7.6` exato em `formula.test.ts`. | Passou |
| T05 | RF07 | Casos de fronteira no parser: `10 / 0`, `P1 / (P2 - P2)`, `0,4 * P1`, `eval(1)`, `toString + 1`, `clamp(5, 10, 0)`, profundidade `> 32`, comprimento `> 500` | Esperado: erros tipados (`DIVISION_BY_ZERO`, `SYNTAX_ERROR`, `UNKNOWN_FUNCTION`, `UNKNOWN_VARIABLE`, `INVALID_CLAMP_BOUNDS`, `EXPRESSION_TOO_COMPLEX`). Observado: 11/11 casos passaram em `formula.test.ts`. | Passou |
| T06 | RF05/RF06 | Modo Guiado aritmético e ponderado com pendente (`P1=8` peso 4, `P2=null` peso 6) e soma de pesos `0` | Esperado: garantida `3.20`, potencial `9.20`, parcial lançadas `8.00`; peso total 0 → `ZERO_TOTAL_WEIGHT`. Observado: 5/5 casos passaram em `grades.test.ts`. | Passou |
| T07 | RF08 | Simulador de Meta com platô plano `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` e saturação `clamp(..., 0, 5.5)` | Esperado: `SUB=7.00` (`alcancavel`), `ja_aprovado` quando `f(0) >= 6`, `impossivel` quando teto `< 6`. Observado: 5/5 casos passaram em `simulator.test.ts`. | Passou |
| T08 | RF09/RF10 | Round-trip JSON do `createDemoSeed()` e rejeição de JSON malformado, `schemaVersion: 2`, FKs órfãs e entidades inválidas | Esperado: seed cobre `seguro`/`atencao`/`reprovado` + fórmula simulável; inválidos retornam `INVALID_BACKUP_SCHEMA`. Observado: 4/4 casos passaram em `backup.test.ts`. | Passou |
| T09 | RF01–RF05, RF11 | CRUD completo no `IndexedDbRepository` preservando `holidays` no semestre e `schedule` na disciplina + `setActiveSemester` | Esperado: dados persistidos, ordenados e apenas 1 semestre ativo por vez. Observado: passou em `indexeddb.test.ts`. | Passou |
| T10 | RF01/RF02, RF11 | `deleteSubject` e `deleteSemester` em cascata sobre `createDemoSeed()` + semestre extra inativo | Esperado: 0 órfãos em `subjects`/`absences`/`gradeVariables`; semestre restante promovido para ativo. Observado: passou em `indexeddb.test.ts`. | Passou |
| T11 | RF09/RF10, RF11 | `importAll` com payload contendo FK órfã sobre base já populada | Esperado: exceção lançada antes de alterar IndexedDB; registros anteriores 100% preservados. Observado: passou em `indexeddb.test.ts`. | Passou |
| T12 | RF12 | Execução de `pnpm build` (`next build` com `output: "export"`, `trailingSlash: true`) | Esperado: exportação estática sem erros contendo `out/index.html` (Landing `/`) e `out/app/index.html` (Demo Web `/app`). Observado: `Compiled successfully in 8.1s`, `Exporting (2/2)`, ambos os arquivos presentes. | Passou |
| T13 | RF01–RF05, RF11 | CRUD completo em SQLite (`Database::open_in_memory`) preservando `semester_holidays`, `subject_schedule`, `absences`, `grade_variables` e `set_active_semester` | Esperado: dados persistidos, ordenados e apenas 1 semestre ativo por vez. Observado: `crud_round_trip_preserves_holidays_schedule_absences_and_variables` e `set_active_semester_keeps_only_one_active` passaram (`cargo test`). | Passou |
| T14 | RF01/RF02, RF11 | Exclusão de disciplina e semestre ativo no SQLite com `PRAGMA foreign_keys = ON` e `ON DELETE CASCADE` | Esperado: 0 registros órfãos em tabelas filhas e promoção do semestre restante mais recente para ativo. Observado: `cascade_delete_removes_children_without_orphans_and_promotes_remaining_semester` passou (`cargo test`). | Passou |
| T15 | RF09/RF10, RF11 | `export_all` / `clear_all` / `import_all` no SQLite e tentativa de `import_all` com FK órfã sobre base já populada | Esperado: round-trip fiel e rollback atômico preservando dados anteriores em erro de FK. Observado: `export_clear_and_import_round_trip` e `import_all_rolls_back_atomically_on_foreign_key_violation` passaram (`cargo test`). | Passou |
| T16 | RF11 | Adapter `createTauriSqliteRepository` mapeando comandos Tauri (`invoke`) e validando schema antes de `import_all` | Esperado: comandos e parâmetros `camelCase` corretos e rejeição de backup inválido sem acionar `invoke`. Observado: 2/2 testes passaram em `src/repositories/__tests__/tauri.test.ts` + `pnpm build` estático sem erros. | Passou |
| T17 | RF10 | Backup JSON com arrays aninhados malformados (`holidays: [null]`, `schedule: [null]`), `gradingMode` inválido, `sortOrder` fracionário e 2 semestres ativos | Esperado: retorno tipado `INVALID_BACKUP_SCHEMA` sem lançar `TypeError`. Observado: falha reproduzida em RED (`TypeError`) e corrigida em GREEN em `backup.test.ts` (5/5). | Passou |
| T18 | RF07/RF08, RNF01 | Fórmulas com 10 níveis de parênteses aninhados vs 40 níveis, variável `__proto__` e `simulateGoal` com variável ausente | Esperado: 10 níveis aceito (`6`), 40 rejeitado (`EXPRESSION_TOO_COMPLEX`), `__proto__` rejeitado (`INVALID_VARIABLE_NAME`), variável ausente → `UNKNOWN_VARIABLE`. Observado: todos passaram em `formula.test.ts`, `validation.test.ts` e `simulator.test.ts`. | Passou |
| T19 | RF01/RF11 | `saveSemester(..., isActive: true)` e `setActiveSemester("non-existent-id")` em ambos os adapters (IndexedDB e Rust SQLite) | Esperado: somente 1 semestre ativo atomicamente e ID inexistente preserva semestre ativo atual. Observado: passou em `indexeddb.test.ts` (6/6) e `cargo test` (5/5). | Passou |
| T20 | RF12, RNF06 | Build completo de produção Web (`pnpm build`) + Desktop Windows (`pnpm tauri build`) | Esperado: `out/index.html`, `out/app/index.html` e instaladores Windows gerados sem erros. Observado: Static Export em `3.9s` + `quorum.exe`, `.msi` (`4.23 MiB`) e `.exe` NSIS (`3.16 MiB`) gerados com código `0`. | Passou |
| T21 | RF10/RF11, RNF01/RNF02 | Auditoria ao vivo de `quorum.exe` (PE `dumpbin`, WebView2 CDP, IPC SQLite, CSP, download JSON em `Downloads`, `PRAGMA busy_timeout=5000` / WAL e instaladores PT-BR) | Esperado: 0 DLLs externas (`sqlite3`/`vcruntime`), 0 erros de console/CSP/rede, 0 requisições externas, download funcional e `cargo test` 6/6. Observado: tudo validado e `Quorum_0.1.0_x64_pt-BR.msi` (`4.24 MiB`) + NSIS (`3.16 MiB`) gerados com código `0`. | Passou |
| T22 | RF08 | Simulador de Meta com 2+ variáveis pendentes (`simulateMultiGoalUniform` + `simulateGoalWithHypotheticals` com nota hipotética válida e fora de `[0, maxGrade]`) | Esperado: meta uniforme `6.86`, meta condicional `6.67` com `P2=8` e rejeição `INVALID_GRADE_VALUE` para `P2=12`. Observado: 8/8 testes passaram em `simulator.test.ts` (total 66/66 Vitest). | Passou |
| T23 | RF12, RNF06 | Execução de CI Multi-SO (`ci.yml`), Release Multi-SO (`release.yml` tag `v0.1.1`) e Deploy de Produção na Vercel (`quorum.vitorsotto.com`) + auditoria CDP Web/Desktop | Esperado: CI verde nos 3 SOs, 7 instaladores publicados em GitHub Releases (`Latest = v0.1.1`), rotas `/`, `/app/` e `/slides/` respondendo `200 OK` e fluxos UI (`DatePicker`, modal **Editar falta**, `-` desseleciona dia, `4h/aula`) sem erros. Observado: CI `#50193303802` (`success`), Release `#50193304361` (`302` → `v0.1.1`), `quorum.vitorsotto.com` (`200 OK`) e `quorum.exe` (`v0.1.1`) verificados sem exceções. | Passou |

---

## Síntese para o Relatório (`docs/relatorio.tex` — Seções 10, 11 e 12)

### Dificuldades, Erros e Refinamentos Reais (Seção 10)
1. **Modelagem de faltas acadêmicas (intervenção humana):** a especificação inicial contava faltas de forma simplificada; a revisão do estudante revelou que faltas ocorrem por aula/dia inteiro e dependem do calendário semestral e feriados, levando à adição de `startDate`/`endDate`, cálculo offline de feriados brasileiros e grade semanal (`weekday` + `classesCount`).
2. **Incompatibilidades de toolchain e ambiente Windows:** `pnpm v12` exigiu `pnpm-workspace.yaml` (`allowBuilds`), o instalador MSVC falhou por UAC (`1602`), disco cheio em `C:` (`2147942512`) e sobreposição de diretórios (`1`), resolvidos instalando em `D:\VS\{BuildTools,Cache,Shared}` e direcionando o build release Cargo para `D:\quorum-cargo-target`.
3. **Código gerado por CLI (`shadcn@4.24.1` / `@base-ui/react`):** componentes gerados vieram com `import { cn } from "cn"`, dependência de `next-themes` não usada e `SelectValue` exibindo IDs internos — corrigidos por inspeção manual e auditoria completa de 16 pontos em browser real.
4. **Bugs sutis capturados na revisão de branch:** exceção `TypeError` em backup corrompido, coerção silenciosa de `totalHours = 0` para `60` no diálogo de disciplina, supercontagem de profundidade no parser e `simulateGoal` omitindo variável não cadastrada — todos corrigidos sob TDD antes do build final.

### Limitações Conhecidas e Evoluções Futuras (Seção 11)
- **Ausência de sincronização multi-dispositivo automática:** por decisão de escopo (zero nuvem/login), a transferência entre dispositivos ocorre manualmente via exportação/importação de backup JSON (`RF10`).
- **Assinatura digital de binários (Code Signing):** os instaladores nativos de Windows, macOS e Linux publicados em GitHub Releases (`v0.1.1`) não são assinados com certificados pagos (EV/Apple Developer ID), podendo exibir avisos padrão do SmartScreen/Gatekeeper na primeira abertura.
- **Feriados municipais e calendários universitários específicos:** feriados nacionais são calculados automaticamente offline, mas feriados locais/recessos específicos de cada universidade exigem cadastro manual na tela de Feriados.

### Discussão Ética e Responsabilidade Técnica (Seção 12)
- **Privacidade por padrão (*local-first*):** dados acadêmicos (notas, faltas, observações médicas ou pessoais) nunca saem do dispositivo do estudante; não há telemetria, rastreadores, contas ou banco remoto, eliminando riscos de vazamento em nuvem.
- **Segurança contra execução arbitrária de código (`RNF01`):** fórmulas matemáticas digitadas pelo usuário são interpretadas exclusivamente por lexer/parser Recursive Descent próprio sobre gramática restrita, com limites anti-DoS e proteção contra chaves de protótipo (`__proto__`, `toString`), evitando vulnerabilidades de XSS/injeção associadas a `eval()` ou `new Function()`.
- **Respeito a termos institucionais:** descartou-se propositalmente qualquer automação ou scraping de portais universitários (ex.: SIGAA), evitando violação de termos de uso, exposição de credenciais institucionais e fragilidade operacional.
- **Responsabilidade e supervisão humana com IA Generativa:** ferramentas de IA aceleraram a escrita de código, testes e documentação, mas demonstraram necessidade estrita de verificação empírica — tanto o modelo de negócio (faltas por dia/feriados e critério padrão/customizável por disciplina) quanto falhas sutis de UI e validação só foram sanados por revisão humana, testes automatizados (70 Vitest + 6 Rust = 76 testes), CI multi-SO e execução real em navegador e build nativo. Todos os resultados reportados correspondem estritamente a execuções verificadas.
