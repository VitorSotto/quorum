import Link from "next/link";
import {
  ArrowRightIcon,
  CalendarDaysIcon,
  CalculatorIcon,
  DatabaseIcon,
  DownloadIcon,
  HardDriveIcon,
  ShieldCheckIcon,
  SparklesIcon,
  TargetIcon,
  TerminalIcon,
} from "lucide-react";
import { BrandMark } from "@/components/brand-mark";
import { ThemeToggle } from "@/components/theme-toggle";
import { FormulaShowcase } from "@/components/landing/formula-showcase";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { Separator } from "@/components/ui/separator";

const DOWNLOAD_URL = process.env.NEXT_PUBLIC_DOWNLOAD_URL;

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-background text-foreground">
      {/* Top Navbar */}
      <header className="sticky top-0 z-30 border-b bg-card/85 backdrop-blur-md">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <Link href="/" className="flex items-center gap-2.5">
            <BrandMark />
            <span className="font-heading text-lg font-bold tracking-tight">
              Quorum
            </span>
          </Link>

          <nav
            className="hidden items-center gap-6 text-sm text-muted-foreground md:flex"
            aria-label="Seções da página"
          >
            <a href="#recursos" className="transition-colors hover:text-foreground">
              Recursos
            </a>
            <a href="#arquitetura" className="transition-colors hover:text-foreground">
              Local-First
            </a>
            <a href="#download" className="transition-colors hover:text-foreground">
              Download Desktop
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Button
              nativeButton={false}
              render={<Link href="/app" />}
              size="sm"
              className="cursor-pointer"
            >
              Testar versão Web
              <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
            </Button>
          </div>
        </div>
      </header>

      <main className="mx-auto flex max-w-6xl flex-col gap-16 px-4 py-12 sm:px-6 lg:py-16">
        {/* Hero */}
        <section className="grid grid-cols-1 items-center gap-10 lg:grid-cols-[1.05fr_0.95fr]">
          <div className="flex flex-col gap-5">
            <Badge variant="secondary" className="w-fit gap-1.5 px-3 py-1">
              <SparklesIcon className="size-3.5 text-primary" aria-hidden="true" />
              100% Offline · Sem login · Open Architecture
            </Badge>

            <h1 className="font-heading text-4xl font-bold tracking-tight sm:text-5xl">
              Suas faltas, seu calendário e suas notas — sob controle real.
            </h1>

            <p className="max-w-xl text-base leading-relaxed text-muted-foreground">
              O <strong className="text-foreground">Quorum</strong> calcula sua
              margem de faltas por aula inteira descontando feriados do semestre
              e avalia qualquer regra de nota do plano de ensino com parser
              matemático seguro e simulador de meta.
            </p>

            <div className="flex flex-wrap items-center gap-3 pt-1">
              <Button
                nativeButton={false}
                render={<Link href="/app" />}
                size="lg"
                className="cursor-pointer"
              >
                Testar versão Web
                <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
              </Button>
              <Button
                nativeButton={false}
                render={<a href="#download" />}
                variant="outline"
                size="lg"
                className="cursor-pointer"
              >
                <DownloadIcon data-icon="inline-start" aria-hidden="true" />
                App Desktop (Tauri + SQLite)
              </Button>
            </div>

            <div className="flex flex-wrap items-center gap-4 pt-2 text-xs text-muted-foreground">
              <span className="flex items-center gap-1.5">
                <ShieldCheckIcon className="size-4 text-primary" aria-hidden="true" />
                Zero eval() / new Function()
              </span>
              <span className="flex items-center gap-1.5">
                <HardDriveIcon className="size-4 text-primary" aria-hidden="true" />
                Dados salvos só no seu dispositivo
              </span>
              <span className="flex items-center gap-1.5">
                <DatabaseIcon className="size-4 text-primary" aria-hidden="true" />
                Backup portátil em JSON
              </span>
            </div>
          </div>

          <FormulaShowcase />
        </section>

        {/* Bento Features */}
        <section id="recursos" className="flex flex-col gap-6">
          <div className="flex flex-col gap-1">
            <h2 className="font-heading text-2xl font-bold sm:text-3xl">
              Construído para a rotina universitária real
            </h2>
            <p className="text-sm text-muted-foreground">
              Cada detalhe desenhado em torno das regras reais de frequência e
              avaliação da graduação.
            </p>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
            <Card className="rounded-2xl md:col-span-2">
              <CardHeader>
                <CalendarDaysIcon className="mb-1 size-5 text-primary" aria-hidden="true" />
                <CardTitle>Calendário letivo, grade semanal e feriados BR offline</CardTitle>
                <CardDescription>
                  Informe início e fim do semestre, marque seus dias de aula e
                  quantas aulas ocorrem por dia. O Quorum calcula feriados
                  nacionais (fixos e móveis pela Páscoa) localmente, aceita
                  recessos customizados e deriva o total real de aulas do
                  semestre.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="rounded-2xl border-highlight-border bg-highlight-surface text-highlight-foreground">
              <CardHeader>
                <TargetIcon className="mb-1 size-5 text-highlight-accent" aria-hidden="true" />
                <CardTitle>Simulador de Meta</CardTitle>
                <CardDescription className="text-highlight-muted">
                  Restou 1 avaliação pendente? Descubra a nota exata necessária
                  mesmo em fórmulas não-lineares com{" "}
                  <code className="font-mono text-highlight-accent">max(P1, SUB)</code> e{" "}
                  <code className="font-mono text-highlight-accent">clamp()</code>.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card className="rounded-2xl">
              <CardHeader>
                <CalculatorIcon className="mb-1 size-5 text-primary" aria-hidden="true" />
                <CardTitle>Faltas sob medida por disciplina</CardTitle>
                <CardDescription>
                  Por padrão considera 1 aula semanal (4h em 60h ou 2h em 30h —
                  máx. 4 faltas em 16 semanas), com regra totalmente customizável
                  para professores que fazem 2 chamadas por dia ou outro critério.
                </CardDescription>
              </CardHeader>
            </Card>

            <Card id="arquitetura" className="rounded-2xl md:col-span-2">
              <CardHeader>
                <DatabaseIcon className="mb-1 size-5 text-primary" aria-hidden="true" />
                <CardTitle>Mesma interface, dois runtimes (Padrão Adapter/Repository)</CardTitle>
                <CardDescription>
                  No navegador, a Demo Web persiste tudo em{" "}
                  <strong className="text-foreground">IndexedDB</strong> sem
                  precisar de conta nem servidor. No computador, o App Desktop
                  usa <strong className="text-foreground">Tauri v2 + Rust + SQLite</strong>{" "}
                  com transações nativas e integridade referencial.
                </CardDescription>
              </CardHeader>
            </Card>
          </div>
        </section>

        {/* Download Desktop Section */}
        <section id="download">
          <Card className="rounded-2xl">
            <CardHeader>
              <CardTitle className="text-2xl">
                Use no navegador agora ou rode nativamente no Desktop
              </CardTitle>
              <CardDescription>
                Exporte e importe seu backup JSON livremente entre a versão
                Web (IndexedDB) e o aplicativo Desktop (SQLite).
              </CardDescription>
              <CardAction>
                <div className="flex flex-wrap gap-2">
                  {DOWNLOAD_URL ? (
                    <Button
                      nativeButton={false}
                      render={
                        <a href={DOWNLOAD_URL} target="_blank" rel="noreferrer" />
                      }
                      className="cursor-pointer"
                    >
                      <DownloadIcon data-icon="inline-start" aria-hidden="true" />
                      Baixar instalador Desktop
                    </Button>
                  ) : null}
                  <Button
                    nativeButton={false}
                    render={<Link href="/app" />}
                    variant={DOWNLOAD_URL ? "outline" : "default"}
                    className="cursor-pointer"
                  >
                    Abrir Demo Web
                    <ArrowRightIcon data-icon="inline-end" aria-hidden="true" />
                  </Button>
                </div>
              </CardAction>
            </CardHeader>

            {!DOWNLOAD_URL ? (
              <CardContent className="flex flex-col gap-3">
                <Separator />
                <div className="flex flex-col gap-2 rounded-xl border bg-muted/40 p-4 text-xs">
                  <span className="flex items-center gap-1.5 font-semibold text-foreground">
                    <TerminalIcon className="size-3.5 text-primary" aria-hidden="true" />
                    Gerar instalador Desktop localmente (Tauri v2 + Rust)
                  </span>
                  <code className="font-mono text-muted-foreground">
                    pnpm install &amp;&amp; pnpm tauri build
                  </code>
                  <span className="text-muted-foreground">
                    Para apontar o botão acima para um instalador publicado (ex.:
                    GitHub Releases), defina{" "}
                    <code className="font-mono">NEXT_PUBLIC_DOWNLOAD_URL</code>{" "}
                    no build estático.
                  </span>
                </div>
              </CardContent>
            ) : null}
          </Card>
        </section>
      </main>

      <footer className="border-t bg-card/60">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-4 py-6 text-xs text-muted-foreground sm:px-6">
          <span>Quorum · Controle de Faltas e Notas Acadêmicas (Local-First)</span>
          <span>Aplicações de IA Generativa (1004767) · UFSCar 2026/2</span>
        </div>
      </footer>
    </div>
  );
}
