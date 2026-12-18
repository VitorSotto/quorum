# PROJETO.md — Quorum

> Documento-base de especificação, requisitos e arquitetura do **Quorum** (Controle de Faltas e Notas Acadêmicas), utilizado como contexto único de engenharia ao longo do desenvolvimento e como fonte direta para o relatório técnico ([docs/relatorio.tex](docs/relatorio.tex)) da disciplina *Aplicações de IA Generativa (1004767) — UFSCar 2026/2*.

---

## 1. Problema, Proposta, Objetivos e Escopo

### 1.1 Problema
Estudantes universitários cursam simultaneamente múltiplas disciplinas com critérios heterogêneos de aprovação: cada disciplina combina uma carga horária própria, uma frequência mínima obrigatória (tipicamente 75%) e regras de nota muito variadas — médias aritméticas, médias ponderadas, provas substitutivas (`max(P1, SUB)`), listas com média interna (`avg(L1, L2)`), bônus com teto (`clamp(..., 0, 10)`). Planilhas improvisadas quebram com facilidade, portais institucionais raramente oferecem simulação de meta ou controle granular de margem de faltas offline, e apps em nuvem impõem cadastro, dependência de internet e exposição de dados acadêmicos pessoais.

### 1.2 Público-Alvo e Cenário de Uso Típico
Estudantes de graduação e pós-graduação.  
**Cenário típico:** no início do semestre, o estudante cadastra o período (ex.: `2026/2`) e suas disciplinas com carga horária/total de aulas, frequência mínima e regra de notas do plano de ensino. Ao longo do semestre, registra faltas conforme ocorrem para acompanhar sua margem segura e lança notas parciais. Antes da última avaliação pendente, consulta o **Simulador de Meta** para saber exatamente quanto precisa tirar para atingir a média de aprovação. Ao trocar de máquina ou formatar o computador, exporta e restaura um backup JSON local.

### 1.3 Objetivos
- Entregar um aplicativo **local-first (100% offline)**, rápido, auditável e visualmente polido para controle de faltas e cálculo flexível de notas.
- Compartilhar **uma única base de regras de negócio e interface** entre dois modos de execução por meio do padrão **Adapter/Repository**:
  1. **App Desktop Local (Principal):** Tauri v2 + Rust + SQLite local.
  2. **Landing Page + Demo Web (Apresentação):** Next.js (Static Export, hospedável na Vercel) com persistência local no navegador via IndexedDB.
- Garantir segurança rigorosa no motor de fórmulas por meio de um **parser próprio (Recursive Descent)** sem qualquer execução dinâmica de código (`eval` ou `new Function` proibidos).

### 1.4 Escopo Incluído (MVP)
- CRUD de semestres com calendário letivo (`startDate` e `endDate`), geração local de feriados nacionais brasileiros (fixos e móveis) e customização de feriados/recessos acadêmicos, além de seleção de semestre ativo.
- CRUD de disciplinas (nome, código opcional, duração da aula em horas, grade semanal por dia da semana e nº de aulas no dia, cálculo automático de aulas/horas pelo calendário descontando feriados ou modo manual, frequência mínima, média mínima de aprovação e modo de cálculo de notas).
- Visão da grade semanal do estudante e registro/edição/exclusão de faltas por data (com sugestão automática de aulas perdidas conforme a grade do dia e alerta para feriados/dias sem aula), com cálculo automático de frequência, margem e status visual.
- Motor de notas com variáveis customizáveis (`P1`, `P2`, `T1`, `L1`, `SUB`, `BONUS`, etc.), Modo Guiado (aritmética e ponderada) e Modo Fórmula Livre (parser seguro).
- Simulador de Meta quando houver exatamente 1 variável pendente.
- Modo Demonstração (seed realista em um clique) e Backup portátil (exportação/importação JSON versionada).
- Landing Page com apresentação, link de download desktop e acesso à Demo Web (`/app`).

### 1.5 Não-Objetivos e Anti-Objetivos (Fora de Escopo)
- **NÃO** implementar autenticação, cadastro de usuários, login social, sincronização em nuvem ou backend remoto (ex.: Supabase/Firebase).
- **NÃO** realizar scraping ou integração com portais universitários (ex.: SIGAA).
- **NÃO** armazenar credenciais, tokens, chaves privadas ou dados pessoais reais em código, prompts, Git ou documentação.
- **Anti-objetivos (o que configura falha mesmo que "funcione"):**
  - Uso de `eval()`, `new Function()` ou bibliotecas de expressão sem auditoria/segurança no motor de fórmulas.
  - Divergência de cálculos entre Desktop e Web (ambos devem executar exatamente `src/core/`).
  - Interface genérica sem hierarquia visual ou acessibilidade comprometida.

---

## 2. Abordagem Arquitetural e Alternativas Consideradas

| Abordagem | Descrição | Trade-offs | Decisão |
|---|---|---|---|
| **A. Repositório único Next.js (`output: "export"`) + `src-tauri/` com Tauri Commands em Rust (`rusqlite`)** | `src/core/` puro em TS; `src/repositories/` abstraindo `IndexedDbRepository` (Web) e `TauriSqliteRepository` (Desktop via `invoke`); `src-tauri/` encapsula schema, migrações e transações SQLite em Rust. | Menor complexidade de build/deploy que monorepo; SQL e integridade isolados no backend Rust; permite testes nativos com `cargo test` em SQLite in-memory; UI 100% compartilhada. | **Escolhida** |
| **B. Monorepo (`packages/core`, `apps/web`, `apps/desktop`)** | Separação física em múltiplos `package.json` via pnpm workspaces. | Aumenta boilerplate de tooling/tsconfig/bundling sem ganho real para uma única UI compartilhada e escopo acadêmico. | Descartada |
| **C. Tauri com `tauri-plugin-sql` (SQL direto no frontend)** | Frontend TypeScript executa queries SQL diretamente pelo plugin oficial. | Espalha SQL e migrações no cliente, reduz coesão do backend Rust e dificulta testar a camada SQLite com `cargo test`. | Descartada |

---

## 3. Requisitos Funcionais Verificáveis (`RF01`–`RF12`)

| ID | Requisito Funcional | Critério de Aceitação Verificável |
|---|---|---|
| **RF01** | **Gestão de Semestres, Calendário Letivo e Feriados:** permitir criar, listar, editar, selecionar como ativo e excluir semestres (ex.: `2026/2`), informando opcionalmente `startDate` e `endDate` (`YYYY-MM-DD`). Quando o intervalo for definido, permitir carregar automaticamente os **feriados nacionais brasileiros** do período (calculados localmente, fixos e móveis) e customizar a lista (adicionar feriados locais/recessos acadêmicos ou remover feriados com aula). Ao excluir um semestre, remover em cascata disciplinas, grade, feriados, faltas e avaliações. | *Inicial:* lista vazia ou com semestres. *Ação:* criar `"2026/2"` (`2026-08-03` a `2026-12-05`), importar feriados nacionais, adicionar recesso customizado `"2026-10-13"` e excluir depois. *Esperado:* feriados do período (`07/09`, `12/10`, `02/11`, `15/11`, `20/11` + customizado) persistidos; `endDate < startDate` bloqueado; exclusão sem registros órfãos. |
| **RF02** | **Gestão de Disciplinas, Critério de Faltas e Grade Semanal:** permitir criar, listar, editar e excluir disciplinas vinculadas a um semestre com `nome`, `codigo` (opcional), **critério customizável de contagem de faltas** (por padrão, **1 aula/semana** valendo `4h` em disciplinas de `60h` ou `2h` em disciplinas de `30h`; com presets para `60h · Padrão (1 falta = 4h)`, `30h · Padrão (1 falta = 2h)`, `60h · 2 chamadas/dia (1 falta = 2h)` e modo **Personalizado** permitindo qualquer `hoursPerClass > 0` e quantidade de chamadas por dia), **grade semanal** (`schedule`: dias da semana + quantidade de aulas/chamadas em cada dia), `workloadMode` (`calendar` calcula automaticamente o total de aulas e horas pelo calendário do semestre descontando feriados; `manual` usa `totalHours` informado), `minAttendancePct` (`0`–`100`, padrão `75`), `passingGrade` (`>= 0`, padrão `6.0`) e configuração de cálculo de notas. Permitir visualizar a semana consolidada do estudante. | *Inicial:* semestre `"2026/2"` com datas e feriados configurados. *Ação:* cadastrar `"IA Generativa"` em modo `calendar` com padrão `60h` (`1` aula/semana de `4h` na Terça → `16` semanas letivas = `64h` → máx. `4` faltas), `"IHC"` em padrão `30h` (`1` aula/semana de `2h` na Sexta → `16` semanas letivas = `32h` → máx. `4` faltas) e `"SO"` no modo customizado `2 chamadas/dia` (`2h/aula`). *Esperado:* disciplina computa exatamente dias letivos × chamadas/dia descontando feriados; prévia ao vivo exibe total de aulas, horas e limite máximo de faltas; disciplina aparece na grade semanal. |
| **RF03** | **Registro de Faltas Integrado à Grade:** permitir adicionar, editar (via modal dedicado) e excluir lançamentos de falta em uma disciplina contendo `date` (YYYY-MM-DD, selecionável via DatePicker `shadcn/ui`), `classesMissed` (inteiro `>= 1` de aulas perdidas naquele dia) e `note` (observação opcional). Quando a disciplina possui grade semanal, pré-preencher automaticamente `classesMissed` para o dia da semana selecionado e exibir aviso não-bloqueante caso a data seja feriado do semestre ou dia fora da grade (suportando reposições). | *Inicial:* disciplina com grade Seg (`1` aula de `4h`). *Ação:* abrir formulário em uma segunda-feira letiva → sugere `1` aula (`4h`); selecionar `2026-09-07` no DatePicker → exibe alerta de feriado. Salvar, abrir modal **"Editar falta"** para ajustar e excluir falta. *Esperado:* histórico ordenado por data exibindo aulas e horas equivalentes, com indicadores recalculados imediatamente. |
| **RF04** | **Cálculo de Frequência e Status Visual:** sobre a carga efetiva da disciplina (derivada do calendário em modo `calendar` ou de `totalHours` em modo `manual`), calcular automaticamente `effectiveTotalClasses`, `effectiveTotalHours`, `totalClassesMissed`, `totalHoursMissed`, `maxAllowedHours`, `maxAllowedClasses`, `remainingHours`, `remainingClasses` (aulas inteiras restantes sem reprovar), `attendancePct` e `status` (`seguro`, `atencao`, `reprovado`). | *Inicial:* disciplina `60h` padrão (`1` aula/sem de `4h` em `16` semanas = `64h`, `75%` → `maxAllowedHours=16h`, `maxAllowedClasses=4` faltas) e disciplina `30h` padrão (`1` aula/sem de `2h` em `16` semanas = `32h`, `75%` → `maxAllowedHours=8h`, `maxAllowedClasses=4` faltas). *Ação:* lançar `0`, `3`, `4` e `5` faltas. *Esperado:* `0` → `100%` / `4` faltas restantes / `seguro`; `3` → `81,25%` / `1` restante / `atencao`; `4` → `75%` / `0` restantes / `atencao`; `5` → `68,75%` / `0` restantes / `reprovado`. Em modo customizado (ex.: `60h` com `2h/aula`), preserva o cálculo exato por chamada (`7` aulas = `14h` em `60h` manual; `8` chamadas em `64h`). |
| **RF05** | **Gestão de Variáveis de Avaliação:** permitir criar, editar e excluir variáveis por disciplina (`identificador` ex. `P1`, `rotulo`, `notaMaxima > 0`, `peso >= 0`, `nota` lançada em `[0, notaMaxima]` ou `null` para pendente). | *Inicial:* disciplina sem avaliações. *Ação:* cadastrar `P1` (`max=10`, `nota=7.5`) e `P2` (`max=10`, pendente). *Esperado:* identificador único (case-insensitive) validado contra palavras reservadas (`avg`, `min`, `max`, `clamp`); alteração entre lançada/pendente persiste corretamente. |
| **RF06** | **Motor de Notas — Modo Guiado:** calcular a nota da disciplina via **média aritmética** ou **média ponderada** configuráveis na UI, informando: (a) nota garantida (pendentes = `0`), (b) potencial máximo (pendentes = `notaMaxima`) e (c) média parcial das avaliações já lançadas. | *Inicial:* `P1=8.0` (peso 4), `P2=pendente` (max 10, peso 6). *Ação:* selecionar Modo Guiado ponderado. *Esperado:* nota garantida = `3.20`, potencial máximo = `9.20`, média parcial lançadas = `8.00`. |
| **RF07** | **Motor de Notas — Modo Fórmula Livre (Parser Seguro):** avaliar expressões definidas pelo usuário com `+`, `-`, `*`, `/`, `-` unário, `( )`, literais numéricos, variáveis da disciplina e funções `avg(...)`, `min(...)`, `max(...)`, `clamp(x, lo, hi)` usando parser **Recursive Descent** próprio (sem `eval`/`new Function`). | *Inicial:* `P1=5`, `SUB=8`, `P2=7`, `L1=9`, `L2=7`. *Ação:* avaliar `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)`. *Esperado:* resultado exato `7.60`; variáveis pendentes computadas como `0` (nota garantida) e `notaMaxima` (potencial máximo). |
| **RF08** | **Simulador de Meta:** quando exatamente 1 variável utilizada na disciplina estiver pendente, calcular a menor nota necessária em `[0, notaMaxima]` (precisão `0.01`, arredondamento para cima) para atingir `mediaMinima`, ou classificar como `ja_aprovado` ou `impossivel`. | *Inicial:* `mediaMinima=6.0`, fórmula `0.4 * max(P1, SUB) + 0.4 * P2 + 0.2 * avg(L1, L2)` com `P1=5`, `P2=7`, `L1=8`, `L2=8`, `SUB=pendente` (`max=10`). *Ação:* executar simulador. *Esperado:* com `SUB=0`, nota = `6.40 >= 6.0` → `ja_aprovado`. Com `P2=4` (`0.4*max(5,SUB)+1.6+1.6 >= 6.0`), precisa `SUB >= 7.00`. Com `P2=0, L1=0, L2=0`, precisa `SUB=15 > 10` → `impossivel`. |
| **RF09** | **Modo Demonstração (Seed):** disponibilizar ação para popular o armazenamento local com um semestre de exemplo completo (múltiplas disciplinas cobrindo status `seguro`, `atencao`, `reprovado`, Modo Guiado e Modo Fórmula Livre com 1 variável pendente). **[Decisão aprovada]:** executa substituição atômica via `importAll` (seed determinístico); quando a base não estiver vazia, exige confirmação explícita recomendando exportar backup JSON antes. | *Inicial:* base vazia ou com dados. *Ação:* acionar "Carregar dados de demonstração" (e confirmar, se houver dados). *Esperado:* semestre e disciplinas de exemplo carregados atomicamente, exibindo cálculos reais de faltas, fórmulas e simulador sem duplicatas. |
| **RF10** | **Exportação e Importação de Backup JSON:** exportar toda a base (semestres, disciplinas, faltas, avaliações) em JSON versionado (`schemaVersion: 1`) e importar restaurando atomicamente após validação estrita. | *Inicial:* base populada. *Ação:* exportar JSON, limpar/alterar dados e importar o arquivo. *Esperado:* estado restaurado com fidelidade exata; JSON inválido ou corrompido é rejeitado sem corromper os dados atuais. |
| **RF11** | **Persistência Local-First via Adapter/Repository:** alternar automaticamente entre `TauriSqliteRepository` (quando rodando em Tauri Desktop) e `IndexedDbRepository` (quando rodando no navegador) sob a mesma interface `QuorumRepository`. | *Inicial:* mesma aplicação compilada. *Ação:* executar CRUD no navegador e no app Tauri, reiniciando ambos. *Esperado:* dados preservados localmente em IndexedDB (Web) e em arquivo SQLite local (Desktop) sem acesso à rede. |
| **RF12** | **Landing Page + Demo Web:** exibir Landing Page na rota `/` apresentando o Quorum, seção de download do app desktop e CTA **"Testar versão Web"** direcionando para `/app`, compatível com `next build` (`output: "export"`). **[Decisão aprovada]:** CTA de download lê `NEXT_PUBLIC_DOWNLOAD_URL` (ex.: GitHub Releases), com fallback informativo para instruções de build/instalação local quando a variável não estiver definida. | *Inicial:* build estático gerado em `out/`. *Ação:* abrir `/` e clicar em "Testar versão Web". *Esperado:* navegação funcional para `/app` com aplicação interativa completa em ambiente estático (sem SSR/API routes) e CTA de download funcional sem links quebrados. |

---

## 4. Requisitos Não Funcionais (`RNF01`–`RNF06`)

- **RNF01 — Segurança do Avaliador de Fórmulas:** implementação 100% própria em TypeScript (Lexer + Parser Recursive Descent + Avaliador AST). Proibido `eval`, `new Function`, `vm` ou execução de código arbitrário. Limites defensivos contra DoS de expressão (tamanho máximo `500` chars, profundidade máxima de AST `32` níveis, máximo `32` argumentos por função).
- **RNF02 — Offline-First e Privacidade:** zero chamadas de rede para operação do aplicativo; todos os dados acadêmicos permanecem exclusivamente no dispositivo do usuário (SQLite local ou IndexedDB do navegador).
- **RNF03 — Consistência de Domínio entre Plataformas:** todo cálculo de frequência, nota, parsing e simulação reside em `src/core/` e é compartilhado integralmente entre Web e Desktop.
- **RNF04 — Qualidade Visual, Responsividade e Acessibilidade:** design system estruturado via `ui-ux-pro-max-skill` + componentes `shadcn/ui` sobre Tailwind CSS, com contraste WCAG AA, navegação por teclado, rótulos ARIA e suporte fluido a desktop e mobile.
- **RNF05 — Determinismo Numérico:** aritmética em ponto flutuante padrão IEEE-754 internamente com tolerância `EPSILON = 1e-9` em comparações de limite (evitando falsos reprovados por `5.999999999999999`), exibição padronizada com 2 casas decimais e arredondamento conservador para cima (`0.01`) na meta sugerida.
- **RNF06 — Reprodutibilidade e Rastreabilidade:** código versionado com Conventional Commits, testes automatizados (`Vitest` + `cargo test`), `README.md` verificável e `DEVLOG.md` espelhando as evidências exigidas em [docs/relatorio.tex](docs/relatorio.tex).

---

## 5. Regras de Negócio, Fronteira e Tratamento de Erros

### 5.1 Calendário Letivo, Feriados e Frequência (Horas-Aula × Encontros Inteiros)
Na rotina universitária, uma disciplina de **60h** normalmente ocorre em um encontro semanal de **4h** (2 blocos consecutivos de 2h), enquanto uma disciplina de **30h** ocorre em **2h/semana**. Embora cada professor possa adotar um critério próprio de chamada (por exemplo, registrar 2 chamadas de 2h por dia ou dividir em dois dias de 2h), o padrão institucional contabiliza **1 aula por encontro semanal** (`4h` em `60h` e `2h` em `30h`). Assim, em um semestre de **16 semanas letivas** com frequência mínima de `75%`, o estudante tem direito a no máximo **4 faltas** (`4 × 4h = 16h` em `64h`, ou `4 × 2h = 8h` em `32h`). O Quorum adota esse padrão automaticamente em novas disciplinas (`standard_60h` com `4h/aula`, `standard_30h` com `2h/aula`) e oferece configuração customizável por disciplina (`split_60h_2x2h` para 2 chamadas/dia de `2h`, ou modo **Personalizado** com `hoursPerClass` e `classesCount` livres).

- **Feriados nacionais brasileiros (100% offline em `src/core/calendar.ts`):**
  - Fixos: `01/01` (Confraternização Universal), `21/04` (Tiradentes), `01/05` (Dia do Trabalho), `07/09` (Independência), `12/10` (Nossa Sra. Aparecida), `02/11` (Finados), `15/11` (Proclamação da República), `20/11` (Dia da Consciência Negra), `25/12` (Natal).
  - Móveis (a partir da Páscoa pelo algoritmo de Meeus-Jones-Butcher): Segunda e Terça de Carnaval (`Páscoa - 48d` e `- 47d`), Sexta-feira Santa (`Páscoa - 2d`) e Corpus Christi (`Páscoa + 60d`).
  - O estudante pode importar esses feriados para o intervalo `[startDate, endDate]`, remover qualquer feriado em que haja aula e adicionar feriados municipais ou recessos universitários (`source: "custom"`).
- **Cálculo de carga efetiva (`effectiveTotalClasses` e `effectiveTotalHours`):**
  - **Modo `calendar`:** percorre todas as datas civis de `semester.startDate` até `semester.endDate` (inclusive, manipuladas em calendário puro `YYYY-MM-DD` sem desvios de fuso horário), ignora datas presentes em `semester.holidays` e, para cada dia cujo `weekday` (`0..6`) exista em `subject.schedule`, acumula `meeting.classesCount`. Assim:
    - `effectiveTotalClasses = sum(classesCount em dias letivos não feriados)`
    - `effectiveTotalHours = effectiveTotalClasses * hoursPerClass`
    - `scheduledDaysCount = quantidade de dias letivos com aula no semestre`
  - **Modo `manual`:** `effectiveTotalHours = subject.totalHours` e `effectiveTotalClasses = Math.floor((effectiveTotalHours + 1e-9) / hoursPerClass)`.
- **Indicadores de frequência:**
  - `maxAllowedHours = Math.round(effectiveTotalHours * (1 - minAttendancePct / 100) * 100) / 100` (precisão de `0.01h`, sem truncar frações exatas como `30h × 25% = 7.5h`; ex.: `64h` com `75%` → `16h`, `32h` com `75%` → `8h`, `60h` com `75%` → `15h`).
  - `maxAllowedClasses = Math.floor((maxAllowedHours + 1e-9) / hoursPerClass)` (ex.: `60h` padrão em `16` semanas = `64h` com `4h/aula` → **máx. `4` faltas**; `30h` padrão em `16` semanas = `32h` com `2h/aula` → **máx. `4` faltas**; `60h` customizado `2×2h/dia` em `16` semanas = `64h` → `8` chamadas de `2h` = `4` dias inteiros; `30h` manual com `1.5h/aula` → `7.5h / 1.5h = 5` aulas).
  - `totalClassesMissed = sum(absence.classesMissed)`
  - `totalHoursMissed = totalClassesMissed * hoursPerClass`
  - `remainingHours = Math.max(0, maxAllowedHours - totalHoursMissed)`
  - `remainingClasses = totalHoursMissed > maxAllowedHours + 1e-9 ? 0 : Math.floor((remainingHours + 1e-9) / hoursPerClass)` *(ex.: em `60h`/`2h/aula` com `7` aulas perdidas = `14h`, resta `1h`, mas `remainingClasses = 0` pois faltar mais `1` aula de `2h` leva a `16h` e reprova).*
  - `attendancePct = Math.max(0, ((effectiveTotalHours - totalHoursMissed) / effectiveTotalHours) * 100)`
  - `exceededTotalHours = totalHoursMissed > effectiveTotalHours` (permitido para não bloquear ajustes de calendário/carga, travando `attendancePct` em `0%`, `remainingHours` e `remainingClasses` em `0`, `status = "reprovado"` e sinalizando alerta explícito na UI).
- **Limiar de status:**
  - `reprovado`: `totalHoursMissed > maxAllowedHours + 1e-9` (equivalente a `attendancePct < minAttendancePct - 1e-9`).
  - `atencao`: não reprovado **e** (`remainingClasses === 0` **ou** `remainingClasses <= Math.max(1, Math.floor(maxAllowedClasses * 0.25))`).
  - `seguro`: caso contrário.

### 5.2 Gramática EBNF do Parser de Fórmulas
```ebnf
expr       := term ( ('+' | '-') term )*
term       := unary ( ('*' | '/') unary )*
unary      := ('+' | '-') unary | primary
primary    := NUMBER
            | IDENT '(' arg_list? ')'
            | IDENT
            | '(' expr ')'
arg_list   := expr ( ',' expr )*
```
- **Números:** inteiros ou decimais com ponto (`.`), ex.: `0.4`, `10`, `.5` (vírgula `,` é exclusivamente separador de argumentos; entrada com vírgula decimal fora de função gera erro orientativo).
- **Identificadores de variáveis:** `/^[A-Za-z_][A-Za-z0-9_]*$/`; palavras reservadas (`avg`, `min`, `max`, `clamp`) não podem ser usadas como nome de variável. Comparação **case-insensitive** (`p1` referencia `P1`), preservando a grafia cadastrada na exibição.
- **Funções suportadas:**
  - `avg(a1, ..., an)` — média aritmética (`n >= 1`).
  - `min(a1, ..., an)` — menor valor (`n >= 1`).
  - `max(a1, ..., an)` — maior valor (`n >= 1`).
  - `clamp(x, lo, hi)` — exatamente 3 argumentos; retorna erro se `lo > hi`.

### 5.3 Simulador de Meta (1 Variável Pendente)
- Ativo apenas quando exatamente **1 variável** da disciplina está com `nota === null` (no Modo Fórmula Livre, considera apenas as variáveis efetivamente referenciadas pela fórmula; se uma variável não usada na fórmula estiver pendente, ela não bloqueia nem entra na simulação).
- Algoritmo unificado para Modo Guiado e Fórmula Livre sobre a AST:
  1. Avalia em `x = 0`: se `f(0) >= mediaMinima - 1e-9` → `{ status: "ja_aprovado", notaNecessaria: 0 }`.
  2. Faz varredura em grade uniforme de `N = 200` subintervalos em `[0, maxNota]` (cobrindo funções por partes como `max(P1, SUB)` e possíveis trechos não-monotônicos) para encontrar o primeiro intervalo `[a, b]` onde `f(b) >= mediaMinima - 1e-9`.
  3. Se nenhum ponto da grade nem `maxNota` atingir `mediaMinima`, retorna `{ status: "impossivel" }`.
  4. Refina o menor `x` em `[a, b]` por **busca binária** (40 iterações), arredonda para cima em múltiplos de `0.01` (`ceilTo2Decimals`), valida que `x <= maxNota` e que `f(x) >= mediaMinima - 1e-9`, retornando `{ status: "alcancavel", notaNecessaria: x }`.

### 5.4 Matriz de Casos de Fronteira e Códigos de Erro

| Cenário / Entrada Inválida | Código de Erro (`DomainErrorCode`) | Comportamento Esperado |
|---|---|---|
| `startDate` ou `endDate` inválida, apenas uma informada, ou `endDate < startDate` | `INVALID_SEMESTER_DATES` | Rejeita criação/edição do semestre. |
| Feriado com data inválida ou duplicada no mesmo semestre | `INVALID_HOLIDAY` | Rejeita data inválida; impede duplicação por data no semestre. |
| Disciplina em modo `calendar` sem datas no semestre, sem dias na grade ou com `0` aulas no período (ex.: tudo feriado) | `EMPTY_CALENDAR_WORKLOAD` | Rejeita salvamento ou sinaliza erro de configuração sem divisão por zero. |
| `schedule` com `weekday` fora de `0..6`, `weekday` duplicado ou `classesCount <= 0` / não inteiro | `INVALID_SCHEDULE` | Rejeita configuração da grade semanal. |
| Modo `manual`: `totalHours <= 0` ou não finito; `hoursPerClass <= 0` ou `hoursPerClass > totalHours` | `INVALID_WORKLOAD` | Rejeita criação/edição da disciplina. |
| `minAttendancePct < 0` ou `> 100` | `INVALID_MIN_ATTENDANCE` | Rejeita criação/edição da disciplina. |
| `passingGrade < 0` ou não finita | `INVALID_PASSING_GRADE` | Rejeita criação/edição da disciplina. |
| Falta com `classesMissed <= 0`, não inteiro ou data inválida | `INVALID_ABSENCE` | Rejeita lançamento da falta. |
| Soma de horas perdidas `> totalHours` | *(alerta, não bloqueio)* | Trava presença em `0%`, margem `0`, status `reprovado`, flag `exceededTotalHours: true`. |
| Identificador de variável vazio, inválido, reservado ou duplicado | `INVALID_VARIABLE_NAME` / `DUPLICATE_VARIABLE` | Rejeita cadastro/edição da variável. |
| `notaMaxima <= 0` ou `nota < 0` ou `nota > notaMaxima` | `INVALID_GRADE_VALUE` | Rejeita lançamento de nota fora do intervalo `[0, notaMaxima]`. |
| Modo Guiado ponderado com soma de pesos `<= 0` | `ZERO_TOTAL_WEIGHT` | Retorna erro tipado sem `NaN`. |
| Fórmula vazia ou erro de sintaxe / parêntese aberto | `SYNTAX_ERROR` | Retorna erro com `position` (índice do caractere) sem crash. |
| Função desconhecida (ex.: `pow(P1, 2)`) | `UNKNOWN_FUNCTION` | Retorna erro listando funções suportadas. |
| Aridade inválida (`avg()`, `clamp(P1, 0)`) | `INVALID_ARITY` | Retorna erro informando aridade esperada. |
| `clamp(x, lo, hi)` com `lo > hi` | `INVALID_CLAMP_BOUNDS` | Retorna erro tipado. |
| Variável referenciada na fórmula não cadastrada | `UNKNOWN_VARIABLE` | Retorna erro com nome da variável ausente. |
| Divisão por zero (`10 / 0`, `P1 / (P2 - P2)`) ou resultado `Infinity`/`NaN` | `DIVISION_BY_ZERO` / `NON_FINITE_RESULT` | Capturado na avaliação da AST; nunca propaga `Infinity`/`NaN`. |
| Expressão `> 500` chars ou aninhamento `> 32` níveis | `EXPRESSION_TOO_COMPLEX` | Rejeita antes de esgotar pilha/memória. |
| Simulador com `0` ou `>= 2` variáveis pendentes | *(status informativo)* | Retorna `sem_pendentes` ou `multiplas_pendentes` (não é erro de crash). |
| JSON de importação malformado, `schemaVersion` desconhecida ou FKs órfãs | `INVALID_BACKUP_SCHEMA` | Rejeição atômica; banco atual permanece intacto. |

---

## 6. Modelo de Dados e Contrato do Adapter (`QuorumRepository`)

### 6.1 Entidades de Domínio (`src/core/types.ts`)
```ts
export type GradingMode = "guided_arithmetic" | "guided_weighted" | "formula";
export type WorkloadMode = "calendar" | "manual";
export type Weekday = 0 | 1 | 2 | 3 | 4 | 5 | 6; // 0 = Domingo .. 6 = Sábado

export interface Holiday {
  date: string;               // YYYY-MM-DD (único dentro do semestre)
  name: string;               // ex: "Independência do Brasil", "Recesso Acadêmico"
  source: "national" | "custom";
}

export interface Semester {
  id: string;
  name: string;
  startDate?: string;         // YYYY-MM-DD (início do calendário letivo)
  endDate?: string;           // YYYY-MM-DD (fim do calendário letivo)
  holidays: Holiday[];
  isActive: boolean;
  createdAt: string;          // ISO-8601
  updatedAt: string;
}

export interface ClassMeeting {
  weekday: Weekday;           // 0..6 (único por disciplina)
  classesCount: number;       // inteiro >= 1 (nº de aulas nesse dia da semana)
}

export interface Subject {
  id: string;
  semesterId: string;
  name: string;
  code?: string;
  workloadMode: WorkloadMode; // "calendar" deriva de startDate..endDate - holidays; "manual" usa totalHours
  totalHours: number;         // usado no modo "manual" (ou snapshot/referência); > 0
  hoursPerClass: number;      // horas por aula/falta (> 0, padrão 4 para 60h e 2 para 30h; customizável)
  schedule: ClassMeeting[];   // dias da semana + aulas/dia (obrigatório em "calendar", opcional em "manual")
  minAttendancePct: number;   // 0..100 (padrão 75)
  passingGrade: number;       // >= 0 (padrão 6.0)
  gradingMode: GradingMode;
  formula?: string;           // obrigatória quando gradingMode === "formula"
  createdAt: string;
  updatedAt: string;
}

export interface Absence {
  id: string;
  subjectId: string;
  date: string;               // YYYY-MM-DD
  classesMissed: number;      // inteiro >= 1 (ex: 1 aula de 2h, ou 2 aulas no dia = 4h)
  note?: string;
  createdAt: string;
}

export interface GradeVariable {
  id: string;
  subjectId: string;
  name: string;               // ex: "P1", "SUB"
  label: string;              // ex: "Prova 1"
  maxGrade: number;           // > 0 (padrão 10)
  weight: number;             // >= 0 (usado em guided_weighted)
  score: number | null;       // null = pendente
  sortOrder: number;
}

export interface BackupPayloadV1 {
  schemaVersion: 1;
  exportedAt: string;
  app: "quorum";
  data: {
    semesters: Semester[];
    subjects: Subject[];
    absences: Absence[];
    gradeVariables: GradeVariable[];
  };
}
```

### 6.2 Interface do Repositório (`src/repositories/types.ts`)
```ts
export interface QuorumRepository {
  // Semesters
  listSemesters(): Promise<Semester[]>;
  saveSemester(semester: Semester): Promise<void>;
  setActiveSemester(semesterId: string): Promise<void>;
  deleteSemester(semesterId: string): Promise<void>; // cascade

  // Subjects
  listSubjectsBySemester(semesterId: string): Promise<Subject[]>;
  getSubject(subjectId: string): Promise<Subject | null>;
  saveSubject(subject: Subject): Promise<void>;
  deleteSubject(subjectId: string): Promise<void>; // cascade

  // Absences
  listAbsencesBySubject(subjectId: string): Promise<Absence[]>;
  saveAbsence(absence: Absence): Promise<void>;
  deleteAbsence(absenceId: string): Promise<void>;

  // Grade Variables
  listGradeVariablesBySubject(subjectId: string): Promise<GradeVariable[]>;
  saveGradeVariable(variable: GradeVariable): Promise<void>;
  deleteGradeVariable(variableId: string): Promise<void>;

  // Backup / Seed (operações atômicas)
  exportAll(): Promise<BackupPayloadV1>;
  importAll(payload: BackupPayloadV1): Promise<void>; // substitui atomicamente
  clearAll(): Promise<void>;
}
```

### 6.3 Schema SQLite (`src-tauri/src/db.rs`)
Tabelas `semesters`, `semester_holidays`, `subjects`, `subject_schedule`, `absences` e `grade_variables` com `PRAGMA foreign_keys = ON;`, `ON DELETE CASCADE` em todas as FKs, restrições `UNIQUE(semester_id, date)` em `semester_holidays` e `UNIQUE(subject_id, weekday)` em `subject_schedule`, e índices por `semester_id` e `subject_id`. Operações compostas (`save_semester` com feriados, `save_subject` com grade, `import_all` e `set_active_semester`) executadas dentro de transação explícita (`BEGIN IMMEDIATE ... COMMIT`).

---

## 7. Stack Tecnológica e Justificativa

| Camada | Tecnologia | Papel e Justificativa |
|---|---|---|
| **Frontend / Static Export** | Next.js (App Router, `output: "export"`), React, TypeScript | Gera bundle estático puro (`out/`) compatível simultaneamente com Vercel (Landing + Demo Web) e Tauri (`frontendDist: "../out"`). |
| **Estilização e Componentes** | Tailwind CSS + `shadcn/ui` + Lucide Icons | Tokens semânticos consistentes, acessibilidade nativa (Radix/Base), controle total do código dos componentes. |
| **Gerenciador de Pacotes** | `pnpm` (`12.29.0`, sobre Node `v26.13.1`) | Instalação determinística e rápida com lockfile estrito. |
| **Testes Frontend/Domínio** | `Vitest` (+ `fake-indexeddb` para testes do repositório Web) | Execução instantânea em TypeScript para TDD do domínio, parser, simulador e repositório IndexedDB. |
| **Persistência Web** | IndexedDB (via wrapper fino `idb`) | Armazenamento local persistente no navegador sem backend nem limite apertado de `localStorage`. |
| **Desktop / Persistência Local** | Tauri v2 + Rust (`rustc`/`cargo 1.100.1`) + `rusqlite` (`bundled`) | Binário desktop leve, SQLite embarcado sem depender de driver do SO e testes unitários rápidos com `cargo test`. *Pré-requisito Windows para Marco 4/5:* MSVC Build Tools (`link.exe`) + WebView2 Runtime. |

---

## 8. Arquitetura de Pastas e Mapeamento de Componentes

```text
quorum/
├── PROJETO.md                     # Especificação e arquitetura (este arquivo)
├── DEVLOG.md                      # Registro cronológico de decisões, testes e refinamentos
├── README.md                      # Instruções verificadas de instalação, build e uso
├── docs/
│   ├── descrição.pdf              # Enunciado oficial do T3
│   └── relatorio.tex              # Modelo LaTeX do relatório final
├── assets/
│   └── icon.svg                   # Ícone oficial do Quorum
├── src/
│   ├── core/                      # Domínio puro (0 dependências de UI/IO)
│   │   ├── types.ts               # Entidades e erros tipados
│   │   ├── validation.ts          # Validações de entidades e invariantes
│   │   ├── calendar.ts            # Feriados BR offline (Páscoa/fixos) e cálculo de aulas no semestre (RF01, RF02)
│   │   ├── attendance.ts          # Cálculos de faltas, margem e status (RF03, RF04)
│   │   ├── formula/
│   │   │   ├── lexer.ts           # Tokenizador seguro (RF07)
│   │   │   ├── parser.ts          # Parser Recursive Descent -> AST (RF07)
│   │   │   └── evaluator.ts       # Avaliador AST + funções avg/min/max/clamp (RF07)
│   │   ├── grades.ts              # Modo Guiado + orquestração com Fórmula Livre (RF06, RF07)
│   │   ├── simulator.ts           # Simulador de Meta sobre AST (RF08)
│   │   ├── backup.ts              # Validação/serialização BackupPayloadV1 (RF10)
│   │   ├── seed.ts                # Gerador de dados de demonstração (RF09)
│   │   └── __tests__/             # Testes unitários Vitest (casos típicos + fronteira)
│   ├── repositories/              # Padrão Adapter / Repository (RF11)
│   │   ├── types.ts               # Contrato QuorumRepository
│   │   ├── indexeddb.ts           # Implementação Web (IndexedDB)
│   │   ├── tauri.ts               # Implementação Desktop (invoke -> Rust)
│   │   ├── runtime.ts             # Detecção Tauri vs Web + factory
│   │   └── __tests__/             # Testes de contrato (fake-indexeddb)
│   ├── components/
│   │   ├── ui/                    # Componentes base shadcn/ui
│   │   ├── landing/               # Seções da Landing Page (RF12)
│   │   └── app/                   # Dashboard, cards, modais CRUD, editor de fórmula, simulador
│   └── app/
│       ├── layout.tsx             # Fontes, metadata, tema
│       ├── page.tsx               # Landing Page (/) (RF12)
│       └── app/
│           └── page.tsx           # Aplicação principal (/app) (RF01–RF11)
└── src-tauri/                     # Backend Desktop Rust/Tauri (RF11)
    ├── Cargo.toml
    ├── tauri.conf.json
    └── src/
        ├── main.rs
        ├── lib.rs                 # Registro de comandos Tauri
        ├── models.rs              # Structs serde espelhando src/core/types.ts
        ├── db.rs                  # Conexão SQLite, migrações, CRUD transacional + #[cfg(test)]
        └── commands.rs            # #[tauri::command] delegando para db.rs
```

### Tabela de Responsabilidades (pronta para `relatorio.tex`, Seção 5)

| Caminho / Componente | Responsabilidade e Interface | Dependências Principais | Requisitos (RF) |
|---|---|---|---|
| `src/core/calendar.ts` | Calcula feriados nacionais brasileiros offline (fixos + móveis pela Páscoa) e deriva total de aulas/horas a partir de `startDate`..`endDate`, grade semanal e feriados. | `src/core/types.ts` | RF01, RF02, RF03 |
| `src/core/attendance.ts` | Calcula total de faltas (aulas e horas), % presença, limite, margem e status (`seguro`/`atencao`/`reprovado`). | `src/core/types.ts`, `src/core/calendar.ts` | RF03, RF04 |
| `src/core/formula/*` | Tokeniza, faz parsing Recursive Descent para AST e avalia expressões matemáticas com segurança. | `src/core/types.ts` | RF07 |
| `src/core/grades.ts` e `simulator.ts` | Calcula notas (Modo Guiado e Fórmula Livre) e resolve meta para 1 variável pendente. | `src/core/formula/*` | RF05, RF06, RF07, RF08 |
| `src/core/backup.ts` e `seed.ts` | Valida/serializa backups JSON (`schemaVersion: 1`) e gera semestre de demonstração. | `src/core/validation.ts` | RF09, RF10 |
| `src/repositories/*` | Implementa o padrão Adapter (`QuorumRepository`) alternando IndexedDB (Web) e Tauri (Desktop). | `idb`, `@tauri-apps/api` | RF01–RF05, RF10, RF11 |
| `src/app/` e `src/components/` | Interface unificada: Landing Page (`/`) e App (`/app`) com `shadcn/ui`. | `src/core/*`, `src/repositories/*` | RF01–RF12 |
| `src-tauri/src/{db,commands,models}.rs` | Persistência SQLite local com integridade referencial, transações e comandos Tauri + `cargo test`. | `tauri`, `rusqlite`, `serde` | RF01–RF05, RF10, RF11 |

---

## 9. O Que Fica para Decisão de Implementação (Builder)

- **Gate obrigatório antes do Marco 3 (UI/UX e Design System):** antes de gerar tokens ou codar telas, ativar `ui-ux-pro-max-skill` e apresentar **múltiplas propostas visuais e de layout** (Landing Page + Dashboard do App) para avaliação e escolha explícita do usuário; só após a escolha configurar `shadcn/ui` e implementar a interface.
- Estrutura interna de estado reativo da UI (React hooks / Context dedicado sobre `QuorumRepository`).
- Detalhes de empacotamento/ícones Tauri (`.ico`/`.png` derivados de `assets/icon.svg`) no Marco 4/5.

---

## 10. Plano de Marcos e Rastreabilidade para `relatorio.tex`

Cada marco será executado com TDD, validação real e registro em `DEVLOG.md`:
- **Marco 1:** Core/Domínio + Parser Seguro + Simulador + Vitest (`RF04`, `RF06`, `RF07`, `RF08`, `RF09`, `RF10`).
- **Marco 2:** Repositório Web (IndexedDB) + Seed + Import/Export + testes de integração (`RF01`–`RF05`, `RF09`–`RF11`).
- **Marco 3:** Exploração de ideias visuais (`ui-ux-pro-max-skill`) com aprovação do usuário → Design System + `shadcn/ui` → Landing Page (`/`) + App Web (`/app`) (`RF01`–`RF12`).
- **Marco 4:** Backend Rust/Tauri + SQLite (`rusqlite`) + `TauriSqliteRepository` + `cargo test` (`RF11`).
- **Marco 5:** Build final (`next build` estático em `out/` pronto para Vercel + build local Windows via Tauri), verificação E2E, `README.md` reprodutível e consolidação dos registros-fonte (`DEVLOG.md`, evidências de teste/build) para [docs/relatorio.tex](docs/relatorio.tex). **[Decisão aprovada]:** build multi-OS via CI, publicação live na Vercel e preenchimento/compilação final do `.tex` (com dados da equipe/RAs) ficam fora do caminho crítico de código, podendo ser executados ao final mediante solicitação.

### Mapa de Alimentação do Relatório
- Seções 2–5 do `.tex` ← este `PROJETO.md`.
- Seções 6–9 e 11 do `.tex` ← `DEVLOG.md`, histórico de commits convencionais, arquivos de teste (`src/**/__tests__/*.test.ts` e `src-tauri/src/db.rs`) e saídas reais de execução.
- Seção 10 e 12 do `.tex` ← `README.md` verificado + análise ética específica (segurança do parser sem `eval`, privacidade local-first, limites de responsabilidade numérica, licenças MIT/Apache-2.0 das bibliotecas e revisão humana do código gerado por IA).
