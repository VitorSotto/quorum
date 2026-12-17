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
| MSVC C++ Build Tools | Pendente (`D:\VSBuildTools`) | Pré-requisito de linkagem Rust/Tauri no Marco 4/5 (ver ocorrência na Fase 1) |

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

---

## Evidências de Testes Executados (Rastreabilidade para Seção 9 de `relatorio.tex`)

| ID | RF | Descrição | Esperado / Observado | Resultado |
|---|---|---|---|---|
| *(a preencher a partir do Marco 1)* | — | — | — | — |
