import { type ReactNode } from "react";
import { Badge } from "@/components/ui/badge";

export function PillButton({
  children,
  onClick,
}: {
  children: ReactNode;
  onClick: () => void;
}) {
  return (
    <Badge
      asChild
      variant="outline"
      className="h-7 rounded-full border-border/50 bg-transparent px-3 py-0 text-muted-foreground shadow-none transition-transform hover:bg-muted hover:text-foreground active:scale-95 [&>svg]:size-3.5"
    >
      <button type="button" onClick={onClick}>
        {children}
      </button>
    </Badge>
  );
}
