import { useEffect, useRef, useState } from "react";
import { Filter } from "lucide-react";
import { Checkbox } from "@/components/ui/checkbox";
import { cn } from "@/lib/utils";
import { msg } from "@/lib/messages";


type FilterLoad = {
  status: string;
};

const STATUS_OPTIONS = [
  { key: "pendente", label: msg("Pendente") },
  { key: "faturado", label: msg("Faturada") },
  { key: "impressa", label: msg("Impressa / aguardando CT-e") },
  { key: "finalizada", label: msg("Finalizada com saída") },
  { key: "corte", label: msg("Erro") },
  { key: "cancelada", label: msg("Cancelada") },
] as const;

const ALL_STATUSES: string[] = STATUS_OPTIONS.map((option) => option.key);

export function ListFilter({
  selectedStatuses = ALL_STATUSES,
  onSelectedStatusesChange = () => {},
}: {
  loads?: FilterLoad[];
  selectedStatuses?: string[];
  onSelectedStatusesChange?: (statuses: string[]) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);

  const hidden = STATUS_OPTIONS.filter((option) => !selectedStatuses.includes(option.key));
  const hiddenCount = hidden.length;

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

  function toggleHidden(key: string, hide: boolean) {
    const next = hide
      ? selectedStatuses.filter((status) => status !== key)
      : [...selectedStatuses, key];

    onSelectedStatusesChange(next);
  }

  return (
    <>
      <div className="relative" ref={box}>
        <button
          type="button"
          onClick={() => setOpen((value) => !value)}
          aria-label={msg("Filtrar lista")}
          aria-expanded={open}
          title={hiddenCount > 0 ? msg("Escondendo {hiddenCount} status", { "hiddenCount": hiddenCount }) : msg("Filtrar lista")}
          className={cn(
            "relative grid h-8 w-8 place-items-center rounded-md border bg-card transition hover:bg-muted",
            hiddenCount > 0 && "border-primary text-primary",
          )}
        >
          <Filter className="h-4 w-4" />
          {hiddenCount > 0 && (
            <span className="absolute -right-1 -top-1 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">
              {hiddenCount}
            </span>
          )}
        </button>

        {open && (
          <div className="absolute left-0 top-9 z-30 w-72 max-w-[calc(100vw-1.5rem)] rounded-lg border bg-card p-1 shadow-lg">
            <div className="px-2 pb-1 pt-2">
              <p className="mb-1 px-1 text-xs font-semibold text-muted-foreground">
                {msg("Ocultar:")}</p>
              <div className="space-y-0.5">
                {STATUS_OPTIONS.map((option) => (
                  <label
                    key={option.key}
                    className="flex cursor-pointer items-center gap-2 rounded px-2 py-1.5 text-sm transition hover:bg-muted"
                  >
                    <Checkbox
                      checked={!selectedStatuses.includes(option.key)}
                      onCheckedChange={(value) => toggleHidden(option.key, value === true)}
                      aria-label={option.label}
                    />
                    {option.label}
                  </label>
                ))}
              </div>
            </div>

            {hiddenCount > 0 && (
              <div className="border-t px-2 py-1.5">
                <button
                  type="button"
                  onClick={() => onSelectedStatusesChange(ALL_STATUSES)}
                  className="text-xs font-medium text-primary hover:underline"
                >
                  {msg("Mostrar todos")}</button>
              </div>
            )}
          </div>
        )}
      </div>
    </>
  );
}
