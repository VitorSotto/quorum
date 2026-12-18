"use client";

import * as React from "react";
import { ptBR } from "date-fns/locale";
import { CalendarIcon, XIcon } from "lucide-react";
import { formatCivilDate, parseCivilDate } from "@/core/calendar";
import { isValidIsoDate } from "@/core/validation";
import { formatIsoDateBr } from "@/lib/format";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/button";
import { Calendar } from "@/components/ui/calendar";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";

interface DatePickerProps {
  id?: string;
  value: string;
  onChange: (isoDate: string) => void;
  placeholder?: string;
  disabled?: boolean;
  clearable?: boolean;
  className?: string;
}

function isoToLocalDate(iso: string): Date | undefined {
  if (!isValidIsoDate(iso)) return undefined;
  const { year, month, day } = parseCivilDate(iso);
  return new Date(year, month - 1, day);
}

export function DatePicker({
  id,
  value,
  onChange,
  placeholder = "Selecionar data",
  disabled = false,
  clearable = false,
  className,
}: DatePickerProps) {
  const [open, setOpen] = React.useState(false);
  const selectedDate = React.useMemo(() => isoToLocalDate(value), [value]);

  const handleSelect = (day: Date | undefined) => {
    if (!day) {
      if (clearable) onChange("");
      return;
    }
    const iso = formatCivilDate(
      day.getFullYear(),
      day.getMonth() + 1,
      day.getDate(),
    );
    onChange(iso);
    setOpen(false);
  };

  return (
    <div className={cn("relative flex items-center", className)}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger
          render={
            <Button
              id={id}
              type="button"
              variant="outline"
              disabled={disabled}
              className={cn(
                "h-9 w-full cursor-pointer justify-start gap-2 rounded-lg px-2.5 text-left font-normal",
                clearable && value ? "pr-8" : "",
                !value && "text-muted-foreground",
              )}
            />
          }
        >
          <CalendarIcon
            className="size-4 shrink-0 text-primary"
            aria-hidden="true"
          />
          <span
            className={cn(
              "truncate text-xs sm:text-sm",
              value ? "font-mono tabular-nums text-foreground" : "",
            )}
          >
            {value && isValidIsoDate(value)
              ? formatIsoDateBr(value)
              : placeholder}
          </span>
        </PopoverTrigger>
        <PopoverContent className="w-auto p-0" align="start">
          <Calendar
            mode="single"
            locale={ptBR}
            selected={selectedDate}
            defaultMonth={selectedDate}
            onSelect={handleSelect}
          />
        </PopoverContent>
      </Popover>

      {clearable && value && !disabled ? (
        <button
          type="button"
          onClick={() => onChange("")}
          aria-label="Limpar data"
          className="absolute right-2 inline-flex size-5 cursor-pointer items-center justify-center rounded text-muted-foreground transition-colors hover:bg-muted hover:text-foreground"
        >
          <XIcon className="size-3.5" aria-hidden="true" />
        </button>
      ) : null}
    </div>
  );
}
