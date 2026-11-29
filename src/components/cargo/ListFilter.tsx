import { useEffect, useRef, useState } from "react";
import { Filter } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";

type FilterLoad = {
  status: string;
};
const STATUS_OPTIONS = [
  { key: "pendente", label: "Pendente" },
  { key: "faturado", label: "Faturada" },
  { key: "impressa", label: "Impressa / aguardando CT-e" },
  { key: "finalizada", label: "Finalizada" },
  { key: "corte", label: "Erro (corte)" },
] as const;

export function ListFilter({
  loads,
  selectedStatuses,
  onSelectedStatusesChange,
}: {
   loads: FilterLoad[];
  selectedStatuses: string[];
  onSelectedStatusesChange: (statuses: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const activeCount = STATUS_OPTIONS.filter(
    (option) => !selectedStatuses.includes(option.key),
  ).length;

  useEffect(() => {
    if (!open) return;

    const away = (event: MouseEvent) => {
      if (box.current && !box.current.contains(event.target as Node)) {
        setOpen(false);
      }
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", away);
    document.addEventListener("keydown", escape);

    return () => {
      document.removeEventListener("mousedown", away);
      document.removeEventListener("keydown", escape);
    };
  }, [open]);

   function toggleStatus(status: string, checked: boolean) {
    const next = checked
      ? [...new Set([...selectedStatuses, status])]
      : selectedStatuses.filter((selected) => selected !== status);
    onSelectedStatusesChange(next);
  }
  function clearFilters() {
    onSelectedStatusesChange(STATUS_OPTIONS.map((option) => option.key));
  }

  return (
    <div className="relative" ref={box}>
      <button
        type="button"
        onClick={() => setOpen((value) => !value)}
        aria-label="Filtrar lista"
        aria-expanded={open}
        className={cn(
          "relative grid h-8 w-8 place-items-center rounded-md border bg-card transition hover:bg-muted",
          activeCount > 0 && "border-primary text-primary",
        )}
      >
        <Filter className="h-4 w-4" />
        {activeCount > 0 && (
          <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
            {activeCount}
          </span>
        )}
      </button>

      {open && (
        <div className="absolute left-0 top-9 z-30 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border bg-card p-1 shadow-lg">
          
                    <div className="max-h-80 overflow-y-auto px-2 pb-1 pt-2">
            <p className="mb-1 px-1 text-xs font-semibold text-muted-foreground">
              Mostrar cargas por status
            </p>

            <div className="space-y-0.5">
              {STATUS_OPTIONS.map((option) => {
                const count = loads.filter(
                  (load) => load.status === option.key,
                ).length;

                return (
                  <label
                    key={option.key}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm transition hover:bg-muted"
                  >
                    <Checkbox
                      checked={selectedStatuses.includes(option.key)}
                      onCheckedChange={(value) =>
                        toggleStatus(option.key, value === true)
                      }
                      aria-label={`Mostrar cargas com status ${option.label}`}
                    />
                    <span>{option.label}</span>
                    <span className="ml-auto text-xs text-muted-foreground">
                      {count}
                    </span>
                  </label>
                );
              })}
            </div>
          </div>

          {activeCount > 0 && (
            <div className="border-t px-2 py-1.5">
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-medium text-primary hover:underline"
              >
                Limpar filtros
              </button>
            </div>
          )}
        </div>
      )}
    </div>
  );
}