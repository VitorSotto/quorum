import * as React from "react";
import { cn } from "@/lib/utils";

export function BrandMark({
  className,
  size = "default",
}: {
  className?: string;
  size?: "sm" | "default" | "lg";
}) {
  const boxSize =
    size === "sm" ? "size-7 text-sm" : size === "lg" ? "size-10 text-xl" : "size-8 text-base";

  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center justify-center rounded-xl bg-primary font-heading font-bold text-primary-foreground shadow-xs select-none",
        boxSize,
        className,
      )}
      aria-hidden="true"
    >
      Q
    </span>
  );
}
