"use client";

import { MoonIcon, SunIcon } from "lucide-react";
import { useTheme } from "@/components/theme-provider";
import { Button } from "@/components/ui/button";

export function ThemeToggle({ showLabel = false }: { showLabel?: boolean }) {
  const { theme, toggleTheme } = useTheme();
  const isDark = theme === "dark";

  return (
    <Button
      type="button"
      variant="outline"
      size={showLabel ? "sm" : "icon"}
      onClick={toggleTheme}
      aria-label={isDark ? "Mudar para tema claro" : "Mudar para tema escuro"}
      className="cursor-pointer"
    >
      {isDark ? (
        <SunIcon data-icon={showLabel ? "inline-start" : undefined} aria-hidden="true" />
      ) : (
        <MoonIcon data-icon={showLabel ? "inline-start" : undefined} aria-hidden="true" />
      )}
      {showLabel ? <span>{isDark ? "Tema claro" : "Tema escuro"}</span> : null}
    </Button>
  );
}
