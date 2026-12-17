"use client";

import * as React from "react";
import { DownloadIcon, SparklesIcon, UploadIcon } from "lucide-react";
import { toast } from "sonner";
import { useQuorum } from "@/hooks/use-quorum";
import { plural, todayIsoLocal } from "@/lib/format";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";

export function DataActions({ compact = false }: { compact?: boolean }) {
  const {
    hasAnyData,
    runtimeTarget,
    loadDemoData,
    exportBackupJson,
    importBackupJson,
  } = useQuorum();
  const [confirmDemoOpen, setConfirmDemoOpen] = React.useState(false);
  const fileInputRef = React.useRef<HTMLInputElement | null>(null);

  const runSeed = async () => {
    try {
      await loadDemoData();
      setConfirmDemoOpen(false);
      toast.success("Dados de demonstração (2026/2) carregados.");
    } catch {
      // erro já reportado pelo toast em useQuorum
    }
  };

  const handleDemoClick = () => {
    if (hasAnyData) {
      setConfirmDemoOpen(true);
    } else {
      void runSeed();
    }
  };

  const handleExport = async () => {
    try {
      const json = await exportBackupJson();
      const blob = new Blob([json], { type: "application/json;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `quorum-backup-${todayIsoLocal()}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      toast.success(
        runtimeTarget === "tauri"
          ? "Backup JSON salvo na pasta Downloads."
          : "Backup JSON exportado com sucesso.",
      );
    } catch (error) {
      toast.error(
        `Erro ao exportar backup: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  const handleImportFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    try {
      const text = await file.text();
      const res = await importBackupJson(text);
      if (!res.ok) {
        toast.error(`Backup inválido: ${res.error.message}`);
        return;
      }
      toast.success(
        `Backup restaurado (${plural(res.value.data.semesters.length, "semestre", "semestres")}, ${plural(res.value.data.subjects.length, "disciplina", "disciplinas")}).`,
      );
    } catch (error) {
      toast.error(
        `Erro ao ler arquivo de backup: ${error instanceof Error ? error.message : String(error)}`,
      );
    }
  };

  return (
    <>
      <div className="flex flex-col gap-2">
        <Button
          type="button"
          variant="secondary"
          size={compact ? "sm" : "default"}
          onClick={handleDemoClick}
          className="w-full justify-start cursor-pointer"
        >
          <SparklesIcon data-icon="inline-start" aria-hidden="true" />
          Modo Demonstração
        </Button>

        <div className="grid grid-cols-2 gap-2">
          <Button
            type="button"
            variant="outline"
            size="sm"
            disabled={!hasAnyData}
            onClick={handleExport}
            className="cursor-pointer"
          >
            <DownloadIcon data-icon="inline-start" aria-hidden="true" />
            Exportar
          </Button>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => fileInputRef.current?.click()}
            className="cursor-pointer"
          >
            <UploadIcon data-icon="inline-start" aria-hidden="true" />
            Importar
          </Button>
        </div>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          onChange={handleImportFile}
          className="sr-only"
          aria-label="Selecionar arquivo JSON de backup"
        />
      </div>

      <AlertDialog open={confirmDemoOpen} onOpenChange={setConfirmDemoOpen}>
        <AlertDialogContent className="sm:max-w-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Substituir dados pelos de demonstração?</AlertDialogTitle>
            <AlertDialogDescription>
              Você já possui dados salvos localmente. Carregar o Modo Demonstração
              substituirá atomicamente todos os semestres e disciplinas atuais.
              Recomendamos exportar um backup JSON antes de continuar.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter className="flex-wrap">
            <AlertDialogCancel>Cancelar</AlertDialogCancel>
            <Button
              type="button"
              variant="outline"
              onClick={handleExport}
              className="cursor-pointer"
            >
              Exportar backup antes
            </Button>
            <AlertDialogAction onClick={runSeed} className="cursor-pointer">
              Carregar demonstração
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
