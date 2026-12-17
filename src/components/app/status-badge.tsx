import { AlertTriangleIcon, CheckCircle2Icon, XCircleIcon } from "lucide-react";
import type { AttendanceStatus } from "@/core/types";
import { cn } from "@/lib/utils";

const STATUS_META: Record<
  AttendanceStatus,
  {
    label: string;
    className: string;
    barClassName: string;
    Icon: typeof CheckCircle2Icon;
  }
> = {
  seguro: {
    label: "Seguro",
    className:
      "border-status-safe-border bg-status-safe-surface text-status-safe",
    barClassName: "bg-primary",
    Icon: CheckCircle2Icon,
  },
  atencao: {
    label: "Atenção",
    className:
      "border-status-warn-border bg-status-warn-surface text-status-warn",
    barClassName: "bg-status-warn",
    Icon: AlertTriangleIcon,
  },
  reprovado: {
    label: "Reprovado",
    className:
      "border-status-danger-border bg-status-danger-surface text-status-danger",
    barClassName: "bg-status-danger",
    Icon: XCircleIcon,
  },
};

export function AttendanceStatusBadge({
  status,
  className,
}: {
  status: AttendanceStatus;
  className?: string;
}) {
  const { label, className: styleClass, Icon } = STATUS_META[status];
  return (
    <span
      className={cn(
        "inline-flex w-fit items-center gap-1 rounded-full border px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        styleClass,
        className,
      )}
    >
      <Icon className="size-3" aria-hidden="true" />
      {label}
    </span>
  );
}

export function getStatusBarClass(status: AttendanceStatus): string {
  return STATUS_META[status].barClassName;
}
