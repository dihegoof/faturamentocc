import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { msg } from "@/lib/messages";
import { getPreferences, loadPreferences, savePreferences, PREFERENCES_EVENT } from "@/lib/preferences";

export const DAYS_PER_PAGE_OPTIONS = [3, 5, 7, 15, 30];

/** Paginação do histórico por dias: quantos dias por página fica salvo no banco, por usuário. */
export function useDaysPagination(totalDays: number) {
  const [page, setPage] = useState(1);
  const [perPage, setPerPageState] = useState(() => {
    const saved = getPreferences().history_days_per_page;
    return DAYS_PER_PAGE_OPTIONS.includes(saved) ? saved : 5;
  });

  useEffect(() => {
    void loadPreferences();
    const sync = () => {
      const saved = getPreferences().history_days_per_page;
      if (DAYS_PER_PAGE_OPTIONS.includes(saved)) setPerPageState(saved);
    };
    window.addEventListener(PREFERENCES_EVENT, sync);
    return () => window.removeEventListener(PREFERENCES_EVENT, sync);
  }, []);
  const totalPages = Math.max(1, Math.ceil(totalDays / perPage));
  const safePage = Math.min(page, totalPages);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const setPerPage = (value: number) => {
    setPerPageState(value);
    void savePreferences({ history_days_per_page: value });
    setPage(1);
  };

  return {
    page: safePage,
    setPage,
    perPage,
    setPerPage,
    totalPages,
    start: (safePage - 1) * perPage,
  };
}

export function SimplePager({
  page,
  totalPages,
  onPage,
}: {
  page: number;
  totalPages: number;
  onPage: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex items-center justify-center gap-2 pt-2">
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page <= 1}
        onClick={() => onPage(page - 1)}
      >
        <ChevronLeft className="size-4" /> {msg("Anterior")}
      </Button>
      <span className="text-sm text-muted-foreground">
        {msg("Página {page} de {total}", { page, total: totalPages })}
      </span>
      <Button
        type="button"
        size="sm"
        variant="outline"
        disabled={page >= totalPages}
        onClick={() => onPage(page + 1)}
      >
        {msg("Próxima")} <ChevronRight className="size-4" />
      </Button>
    </div>
  );
}

export function DaysPager({
  page,
  totalPages,
  perPage,
  onPage,
  onPerPage,
}: {
  page: number;
  totalPages: number;
  perPage: number;
  onPage: (page: number) => void;
  onPerPage: (value: number) => void;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2 pt-3">
      <label className="flex items-center gap-2 text-sm text-muted-foreground">
        {msg("Dias por página")}
        <select
          value={perPage}
          onChange={(e) => onPerPage(Number(e.target.value))}
          className="h-8 rounded-md border bg-card px-2 text-sm text-foreground"
        >
          {DAYS_PER_PAGE_OPTIONS.map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </select>
      </label>
      <SimplePager page={page} totalPages={totalPages} onPage={onPage} />
    </div>
  );
}
