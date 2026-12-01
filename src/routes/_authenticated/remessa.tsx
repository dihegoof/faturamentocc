import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ClipboardPaste, PackagePlus } from "lucide-react";
import { AccountShell } from "@/components/cargo/AccountShell";
import { AppHeader } from "@/components/cargo/AppHeader";
import { LoadModal } from "@/components/cargo/LoadModal";
import { LoadTile } from "@/components/cargo/LoadTile";
import { HistoryStrip } from "@/components/cargo/HistoryStrip";
import { SearchBox } from "@/components/cargo/SearchBox";
import { ImportTextDialog } from "@/components/cargo/ImportTextDialog";
import { ImportMBDialog } from "@/components/cargo/ImportMBDialog";
import { Button } from "@/components/ui/button";
import { useLoadsRange, useNow } from "@/hooks/use-loads";
import {
  countsTime,
  importedToday,
  isAgendaLocked,
  isAwaitingRemessa,
  isFutureLoad,
  matchesSearch,
  showsInToday,
  sortByReadiness,
  todayISO,
  sortByStatusOrder,
  type CargoLoad,
} from "@/lib/cargo";
import { cn } from "@/lib/utils";
import { ListFilter } from "@/components/cargo/ListFilter";
import { AwaitingButton, AwaitingDialog } from "@/components/cargo/AwaitingDialog";

export const Route = createFileRoute("/_authenticated/remessa")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: "Remessa — Cargas CocaCola" },
      { name: "description", content: "Importação de cargas e acompanhamento do dia em tempo real." },
      { property: "og:title", content: "Remessa — Cargas CocaCola" },
      { property: "og:description", content: "Importação e acompanhamento de cargas." },
    ],
  }),
  component: () => (
    <AccountShell>
      <Remessa />
    </AccountShell>
  ),
});

const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

function Remessa() {
  const { data: range = [], days } = useLoadsRange();
  const now = useNow();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [importText, setImportText] = useState(false);
  const [mb, setMb] = useState(false);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "pendente",
    "faturado",
    "impressa",
    "corte",
    "finalizada",
  ]);
  const byStatus = (l: CargoLoad) => selectedStatuses.includes(l.status);
  const [awaitingOpen, setAwaitingOpen] = useState(false);
  const perDay = useMemo(() => {
    const m = new Map<string, number>();
    range.forEach((l) => m.set(l.load_date, (m.get(l.load_date) ?? 0) + 1));
    return m;
  }, [range]);
  const max = Math.max(1, ...perDay.values());
  const barDays = useMemo(() => {
    const future = [...perDay.keys()].filter((d) => d > (days[0] ?? "")).sort();
    return [...[...days].reverse(), ...future];
  }, [perDay, days]);
  const searching = !!q.trim();
  /** Cargas de hoje prontas para faturar, incluindo as importadas hoje com previsão de dias atrás. */
  const todays = sortByStatusOrder(
    sortByReadiness(
      range.filter(
        (l) =>
          (showsInToday(l, today) || (importedToday(l, today) && l.load_date < today)) &&
          !isAwaitingRemessa(l),
      ),
      today,
    ),
  );
  /**
   * Pendências da REMESSA: cargas aguardando sincronia cujo dia já passou
   * (ou chegou). Só a Remessa vê esta lista.
   */
  const pendingsRemessa = sortByReadiness(
    range.filter((l) => isAwaitingRemessa(l)),
    today,
  );
  /** Previstas para depois de hoje: aparecem, mas bloqueadas. */
  const upcoming = sortByStatusOrder(
    range.filter((l) => isFutureLoad(l, today)),
  );
  const dayList = todays.filter(byStatus);
  const upcomingVisible = upcoming.filter(byStatus);
  const pendingsVisible = pendingsRemessa;
  const results = sortByStatusOrder(
    range.filter((l) => matchesSearch(l, q)),
  );
  const dayLoads = range.filter((l) => l.load_date === date);
  const tile = (l: CargoLoad, inDayList = false) => {
    /** Carga de outro dia, ou ainda esperando confirmação: não abre. */
    const locked = isFutureLoad(l, today) || isAgendaLocked(l);
    const atrasada = l.load_date < today;
    return (
      <div className="space-y-1">
        {inDayList && atrasada && (
          <p className="px-1 text-xs font-semibold text-red-600">Previsto para {br(l.load_date)} (atrasada)</p>
        )}
        <LoadTile
          load={l}
          profile="remessa"
          now={now}
          colored={l.load_date === today}
          showTime={countsTime(l, today)}
          onOpen={() => { if (!locked) setOpenId(l.id); }}
          className={cn(locked && "cursor-not-allowed opacity-55 saturate-50")}
          aria-disabled={locked}
        />
      </div>
    );
  };
  const open = range.find((l) => l.id === openId) ?? null;

  const dayListIds = new Set(dayList.map((l) => l.id));
  const historyItems = searching
    ? sortByStatusOrder(sortByReadiness(range.filter((l) => matchesSearch(l, q)), today))
    : sortByStatusOrder(sortByReadiness(dayLoads.filter((l) => !dayListIds.has(l.id)), today));

  return (
    <div className="min-h-screen">
      <AppHeader profile="remessa">
        <Button size="sm" variant="secondary" onClick={() => setImportText(true)}>
          <ClipboardPaste className="h-4 w-4" /> Importar cargas
        </Button>
        <Button size="sm" variant="secondary" onClick={() => setMb(true)}>
          <PackagePlus className="h-4 w-4" /> Importar MB
        </Button>
      </AppHeader>
      <main className="mx-auto max-w-[1500px] space-y-5 p-4 md:p-6">
        <SearchBox value={q} onChange={setQ} />
        {(searching || todays.length > 0) && (
          <section>
            <div className="mb-2 flex items-center gap-2">
              <h2 className="font-display text-lg font-bold uppercase">
                {searching ? `Resultados (${results.length})` : `Cargas de hoje (${dayList.length})`}
              </h2>
              {!searching && (
                <ListFilter
                  selectedStatuses={selectedStatuses}
                  onSelectedStatusesChange={setSelectedStatuses}
                />
              )}
              <AwaitingButton loads={pendingsVisible} onOpen={() => setAwaitingOpen(true)} />
            </div>
            {(searching ? results : dayList).length ? (
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
                {(searching ? results : dayList).map((l) => (
                  <div key={l.id}>{tile(l, !searching)}</div>
                ))}
              </div>
            ) : (
              <p className="py-6 text-center text-muted-foreground">Nenhuma carga disponível para hoje!</p>
            )}
          </section>
        )}
        {!searching && upcomingVisible.length > 0 && (
          <section>
            <h2 className="mb-1 font-display text-lg font-bold uppercase">Próximos dias ({upcomingVisible.length})</h2>
            <p className="mb-2 text-sm text-muted-foreground">
              Cargas previstas para depois de hoje — bloqueadas até o dia delas.
            </p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {upcomingVisible.map((l) => <div key={l.id}>{tile(l)}</div>)}
            </div>
          </section>
        )}
        {!searching && (
          <section className="rounded-lg border bg-card p-3">
            <div className="mb-2 flex items-center justify-between">
              <h2 className="font-display text-lg font-bold uppercase">Histórico por data prevista</h2>
              <span className="text-xs text-muted-foreground">{range.length} cargas no período</span>
            </div>
            <div className="flex gap-1 overflow-x-auto pb-1">
              {barDays.map((d) => {
                const n = perDay.get(d) ?? 0;
                return (
                  <button
                    key={d}
                    onClick={() => setDate(d)}
                    className={cn(
                      "flex w-10 shrink-0 flex-col items-center gap-1 rounded p-1 text-[10px] transition-colors",
                      d === date ? "bg-primary text-primary-foreground" : "hover:bg-muted",
                    )}
                    title={`${n} carga(s)`}
                  >
                    <span className="flex h-12 w-3 items-end rounded-sm bg-muted">
                      <span
                        className={cn("w-full rounded-sm", d === date ? "bg-primary-foreground" : "bg-primary")}
                        style={{ height: `${(n / max) * 100}%` }}
                      />
                    </span>
                    <span className="font-mono">{d.slice(8, 10)}/{d.slice(5, 7)}</span>
                  </button>
                );
              })}
            </div>
          </section>
        )}

        <HistoryStrip
          title={`Histórico — previstas para ${date.slice(8, 10)}/${date.slice(5, 7)} (${historyItems.length})`}
          empty="Nenhuma carga prevista para este dia"
          items={historyItems}
          render={tile}
        />

      </main>
      <AwaitingDialog
        open={awaitingOpen}
        onOpenChange={setAwaitingOpen}
        loads={pendingsVisible}
        now={now}
      />
      <LoadModal load={open} onClose={() => setOpenId(null)} profile="remessa" />
      <ImportTextDialog open={importText} onOpenChange={setImportText} />
      <ImportMBDialog open={mb} onOpenChange={setMb} />
    </div>
  );
}