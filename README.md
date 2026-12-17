<p align="center">
  <img src="assets/icon.svg" width="72" height="72" alt="Quorum" />
</p>

# Quorum — Controle de Faltas e Notas Acadêmicas (Local-First)

Aplicativo acadêmico **100% local-first (offline)** para controle de frequência por aula inteira, calendário semestral com feriados e cálculo flexível de notas universitárias com **parser matemático seguro próprio** (zero `eval()` / `new Function()`) e **Simulador de Meta**.

Desenvolvido como projeto da disciplina **Aplicações de IA Generativa (1004767 — UFSCar 2026/2)** seguindo processo incremental, TDD e rastreabilidade completa em [PROJETO.md](PROJETO.md) e [DEVLOG.md](DEVLOG.md).

---

## Modos de Execução (Arquitetura Adapter / Repository)

Uma única base de regras de negócio ([src/core/](src/core/)) e interface ([src/app/](src/app/), [src/components/](src/components/)) executa em dois ambientes sem backend em nuvem ou login:

| Modo | Stack | Persistência Local | Finalidade |
|---|---|---|---|
| **Desktop (Principal)** | Tauri v2 + Rust + `rusqlite` | SQLite local (`PRAGMA foreign_keys = ON`, `ON DELETE CASCADE`) | Uso diário offline com instalador nativo |
| **Web + Landing Page (Demo)** | Next.js 15 (`output: "export"`) + `idb` | IndexedDB no navegador | Apresentação na Vercel (`/` + botão **Testar versão Web** → `/app`) |

O contrato único [QuorumRepository](src/repositories/types.ts) seleciona automaticamente o adaptador em tempo de execução via [detectRuntime()](src/repositories/runtime.ts) (`TauriSqliteRepository` no Desktop, `IndexedDbRepository` no navegador).

---

## Funcionalidades Principais (`RF01`–`RF12`)

- **Semestres, Calendário e Feriados (`RF01`):** datas de início/fim do semestre letivo, cálculo offline dos feriados nacionais brasileiros (fixos + móveis a partir da Páscoa pelo algoritmo Meeus-Jones-Butcher) e edição/adição de feriados municipais ou recessos.
- **Grade Semanal, Critério de Faltas e Carga Horária (`RF02`):** cadastro de disciplinas em modo **Calendário do Semestre** (grade semanal por dia + aulas/dia, descontando feriados automaticamente) ou **Manual**, com **critério customizável de contagem de faltas por professor** — por padrão, **1 aula/semana** (`4h` em disciplinas de `60h` ou `2h` em disciplinas de `30h`, totalizando no máximo **4 faltas** em 16 semanas letivas), com presets para `2 chamadas/dia (2h)` e modo totalmente **Personalizado**, além da visualização consolidada da semana do estudante.
- **Controle de Faltas por Aula Inteira (`RF03`, `RF04`):** lançamento por data com pré-preenchimento pela grade semanal, avisos não-bloqueantes para feriados ou dias fora da grade, cálculo automático de presença %, horas/aulas perdidas, margem de **aulas inteiras restantes** e status visual (`Seguro` / `Atenção` / `Reprovado`).
- **Motor de Notas Configurável (`RF05`, `RF06`, `RF07`):**
  - Variáveis customizáveis por disciplina (`P1`, `P2`, `T1`, `L1`, `SUB`, `BONUS`, etc.) com nota máxima, peso e status lançada/pendente.
  - **Modo Guiado:** média aritmética ou ponderada.
  - **Modo Fórmula Livre:** parser próprio **Recursive Descent** ([src/core/formula/](src/core/formula/)) suportando `+`, `-`, `*`, `/`, unários, parênteses e funções `avg`, `min`, `max`, `clamp` — ex.: `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)`. Limites anti-DoS de comprimento (`500` chars), profundidade (`32`) e argumentos (`32`).
- **Simulador de Meta (`RF08`):** com 1 variável pendente referenciada, calcula a nota mínima necessária (arredondada conservadoramente para cima em `0,01`), ou indica **Já aprovado** / **Matematicamente impossível**, lidando inclusive com platôs planos (`max`, `clamp`). Com **2 ou mais avaliações pendentes**, calcula a **meta uniforme** (nota mínima igual em todas as pendentes) e oferece **simulação hipotética interativa** (o estudante escolhe a variável alvo e testa notas hipotéticas nas demais).
- **Modo Demonstração e Backup JSON (`RF09`, `RF10`):** população atômica de um semestre completo de exemplo (`2026/2`) com confirmação quando há dados salvos, e exportação/importação de backup versionado (`schemaVersion: 1`) com validação estrita de schema e integridade referencial antes de alterar o banco local.
- **Interface Bento Moderno + Tema Claro/Escuro (`RNF04`, `RF12`):** construído com `shadcn/ui` (`@base-ui/react`) + Tailwind CSS v4, Landing Page (`/`) com demonstração interativa real do parser seguro e download configurável via `NEXT_PUBLIC_DOWNLOAD_URL`.

---

## Requisitos de Ambiente

### Para Modo Web e Testes TypeScript
- **Node.js** `>= 20` (validado em `v26.13.1`)
- **pnpm** `>= 10` (validado em `12.29.0`)

### Adicionais para App Desktop (Tauri v2 + Rust + SQLite)
- **Rust / Cargo** `stable` (validado em `1.100.1` / `stable-x86_64-pc-windows-msvc`)
- **Windows:** Visual Studio 2022 C++ Build Tools (workload *Desktop development with C++*) e Microsoft Edge WebView2 Runtime (já presente no Windows 10/11).
- **Linux / macOS:** dependências padrão do [Tauri v2 Prerequisites](https://v2.tauri.app/start/prerequisites/).

---

## Como Executar, Testar e Gerar Builds

### 1. Instalar dependências
```bash
pnpm install
```

### 2. Executar suítes de testes e verificação de tipos
```bash
# Type-checking TypeScript
pnpm typecheck

# Testes unitários e de integração (Domínio + Parser + Simulador + Backup + IndexedDB + Adapter Tauri)
pnpm test

# Testes nativos em Rust sobre SQLite em memória (CRUD, cascade, transações e rollback atômico)
cargo test --manifest-path src-tauri/Cargo.toml
```

### 3. Executar em desenvolvimento
```bash
# Modo Web (Landing Page em http://localhost:3000 e App em http://localhost:3000/app)
pnpm dev

# Modo Desktop nativo (Tauri v2 + SQLite local, abre diretamente em /app)
pnpm tauri dev
```

### 4. Gerar builds de produção
```bash
# Static Export para hospedagem na Vercel (gera diretório out/ com index.html e app/index.html)
pnpm build

# App Desktop + instaladores nativos (executa pnpm build antes automaticamente)
pnpm tauri build
```

> **Dica (Windows com pouco espaço em `C:`):** defina `CARGO_TARGET_DIR` para outra unidade antes de compilar o Desktop:
> ```powershell
> $env:CARGO_TARGET_DIR = "D:\quorum-cargo-target"
> pnpm tauri build
> ```

> **Demo Web em produção (Vercel):** [https://quorum.vitorsotto.com](https://quorum.vitorsotto.com)  
> **Apresentação (Slides online):** [https://quorum.vitorsotto.com/slides/](https://quorum.vitorsotto.com/slides/)  
> **Instaladores Desktop Multi-SO (GitHub Releases):** [https://github.com/VitorSotto/quorum/releases/latest](https://github.com/VitorSotto/quorum/releases/latest) (Windows `.msi`/`.exe` PT-BR, macOS Apple Silicon `.dmg`, Linux `.deb`/`.rpm`/`.AppImage`)

> **Link de Download na Landing Page (opcional):** defina `NEXT_PUBLIC_DOWNLOAD_URL` no ambiente de build (configurado na Vercel para `https://github.com/VitorSotto/quorum/releases/latest`); quando omitida, a seção de download orienta o build local via `pnpm tauri build`.

---

## Estrutura de Pastas

```text
quorum/
├── assets/                   # Identidade visual (icon.svg)
├── design-system/quorum/     # Diretriz visual aprovada (MASTER.md)
├── docs/                     # Enunciado (descrição.pdf), modelo LaTeX (relatorio.tex) e plano
├── src/
│   ├── core/                 # Domínio puro (0 dependências de UI/IO)
│   │   ├── formula/          # Lexer, Parser Recursive Descent e Evaluator seguros
│   │   ├── calendar.ts       # Calendário civil UTC e feriados BR offline
│   │   ├── attendance.ts     # Cálculo de faltas por aula inteira e status
│   │   ├── grades.ts         # Motor de notas (guiado e fórmula livre)
│   │   ├── simulator.ts      # Simulador de meta (varredura + busca binária)
│   │   ├── backup.ts         # Serialização e validação estrita v1
│   │   ├── seed.ts           # Dataset de demonstração (2026/2)
│   │   └── __tests__/        # Suites Vitest do domínio
│   ├── repositories/         # Contrato QuorumRepository + IndexedDB + Tauri + Runtime
│   ├── hooks/                # Estado reativo da aplicação (useQuorum)
│   ├── components/           # Primitivos shadcn/ui, componentes do App e Landing Page
│   └── app/                  # Rotas Next.js: "/" (Landing) e "/app" (Aplicação)
├── src-tauri/                # Backend nativo Rust/Tauri v2 + SQLite (rusqlite)
│   ├── src/                  # models.rs, db.rs (+ cargo test), commands.rs, lib.rs, main.rs
│   ├── capabilities/         # Permissão mínima (core:default)
│   └── tauri.conf.json       # Configuração da janela (/app/), CSP local e bundle
├── PROJETO.md                # Especificação completa (RF01–RF12, RNF01–RNF06, arquitetura)
└── DEVLOG.md                 # Diário técnico factual, decisões e evidências de testes
```

---

## Roteiro Curto de Demonstração (Mapeado a `RF01`–`RF12`)

1. **Landing Page e Parser ao Vivo (`RF12`, `RF07`):** abra `/` (ou `out/index.html` servido localmente), teste a fórmula interativa alterando `P1`/`SUB` ou digitando um erro sintático (`0,4 * P1`, `eval(1)`), depois clique em **Testar versão Web** para ir a `/app`.
2. **Modo Demonstração e Semestre/Feriados (`RF09`, `RF01`):** no estado vazio de `/app`, clique em **Carregar Modo Demonstração**. Confira o semestre `2026/2`, abra **Feriados** para inspecionar os feriados nacionais calculados offline e adicione/remova um recesso customizado.
3. **Grade Semanal e Faltas por Aula Inteira (`RF02`, `RF03`, `RF04`):** alterne para **Grade semanal** para ver a semana consolidada; volte às disciplinas e observe os três estados (`Seguro`, `Atenção`, `Reprovado`). Abra uma disciplina na aba **Faltas**, selecione uma data de feriado (veja o aviso) e registre uma falta conferindo o recálculo imediato de presença % e aulas inteiras restantes.
4. **Fórmula Livre e Simulador de Meta (`RF05`, `RF06`, `RF07`, `RF08`):** abra *Aplicações de IA Generativa* → aba **Notas**, visualize a fórmula `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` com `SUB` pendente e confira a meta exata calculada pelo **Simulador de Meta**. Teste uma divisão por zero (`P1 / 0`) no editor para ver o erro amigável com posição.
5. **Portabilidade e Persistência Local (`RF10`, `RF11`):** clique em **Exportar** para baixar o backup JSON, recarregue a página (os dados persistem offline via IndexedDB na Web ou SQLite no Desktop) e teste **Importar** tanto com o arquivo exportado quanto com um JSON corrompido (rejeitado atomicamente sem apagar os dados existentes).
