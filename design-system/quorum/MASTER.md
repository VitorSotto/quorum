# Design System — Quorum (Bento Moderno / "Campus Modular")

> Direção visual escolhida pelo usuário a partir da ideação com `ui-ux-pro-max`, implementada sobre `shadcn/ui` + Tailwind CSS v4 com suporte completo a **Modo Claro** e **Modo Escuro** via tokens semânticos.

## 1. Princípios Visuais
- **Estilo:** Bento Box Grid (`rounded-2xl`, espaçamento consistente em múltiplos de 4/8px, cards modulares limpos, foco imediato em métricas tabulares).
- **Hierarquia:** KPIs do semestre e alertas de frequência no topo; grade de disciplinas em cards escaneáveis; detalhe completo (Faltas / Notas / Simulador) sem poluição visual.
- **Acessibilidade:** contraste ≥ 4.5:1 em ambos os temas, navegação por teclado, `aria-invalid` / `Field` nos formulários, ícones decorativos com `aria-hidden="true"`, status sempre acompanhados de texto/rótulo (nunca só cor), suporte a `prefers-reduced-motion`.

## 2. Tipografia (`next/font/google`)
- **Títulos / Display:** `Outfit` (`--font-heading`) — geométrica moderna, limpa e distintiva.
- **Corpo / UI:** `Work Sans` (`--font-sans`) — legibilidade alta em tabelas, formulários e rótulos.
- **Dados / Fórmulas / Datas:** `Fira Code` (`--font-mono`, `tabular-nums`) — precisão visual para fórmulas matemáticas, percentuais de presença e notas.

## 3. Tokens Semânticos de Cor

| Papel | Modo Claro | Modo Escuro | Uso |
|---|---|---|---|
| `--background` | `#F4F6F5` | `#0A0E0D` | Canvas principal |
| `--card` | `#FFFFFF` | `#111715` | Superfície dos cards Bento e sidebar |
| `--foreground` | `#0F172A` | `#F1F5F3` | Texto principal |
| `--muted` / `--muted-foreground` | `#E8EFEC` / `#4B5B56` | `#18221F` / `#97AAA3` | Superfícies secundárias e legendas |
| `--border` | `#DDE6E2` | `#212E2A` | Bordas sutis de cards e divisores |
| `--primary` / `--primary-foreground` | `#059669` / `#FFFFFF` | `#10B981` / `#042F2E` | Identidade Quorum (Emerald), CTAs, item ativo |
| `--status-safe` / surface | `#047857` / `#ECFDF5` | `#34D399` / `#0A291F` | Frequência Segura / Aprovado |
| `--status-warn` / surface | `#B45309` / `#FFFBEB` | `#FBBF24` / `#2A200B` | Frequência Atenção / Alerta de feriado |
| `--status-danger` / surface | `#B91C1C` / `#FEF2F2` | `#F87171` / `#2B1214` | Reprovado por falta / Impossível / Erro |

## 4. Layout e Arquitetura de Navegação
- **Landing Page (`/`):** Navbar fixa discreta (logo Quorum, alternador Claro/Escuro, links rápidos, CTA "Testar versão Web") → Hero com proposta de valor + preview interativo real do parser seguro (`0.4 * max(P1, SUB) + ...`) → Bento Grid de recursos (Calendário + Feriados BR, Controle por Aula Inteira, Parser Seguro + Simulador, Local-First SQLite/IndexedDB) → Seção de Download Desktop (`NEXT_PUBLIC_DOWNLOAD_URL` com fallback informativo).
- **App (`/app`):** Sidebar lateral fixa no desktop (e `Sheet` recolhível no mobile) com seletor de semestre, navegação (`Visão Geral`, `Grade Semanal`, `Calendário & Feriados`), ações de dados (`Modo Demonstração`, `Exportar/Importar JSON`), alternador Claro/Escuro e badge discreto do runtime ativo (`Web · IndexedDB` ou `Desktop · SQLite`).
