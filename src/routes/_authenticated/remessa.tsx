import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState } from "react";
import { ClipboardPaste, Filter, PackagePlus, PackageOpen } from "lucide-react";
import { AccountShell } from "@/components/cargo/AccountShell";
import { AppHeader, HeaderActionsMenu } from "@/components/cargo/AppHeader";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { LoadModal } from "@/components/cargo/LoadModal";
import { LoadTile } from "@/components/cargo/LoadTile";
import { toneFor } from "@/components/cargo/tones";
import type { DateRange } from "react-day-picker";
import { ptBR } from "date-fns/locale";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { SearchBox } from "@/components/cargo/SearchBox";
import { executarComandoBusca } from "@/lib/comandos-busca";
import { ImportTextDialog } from "@/components/cargo/ImportTextDialog";
import { ImportMBDialog } from "@/components/cargo/ImportMBDialog";
import { Button } from "@/components/ui/button";
import { useLoadsRange, useNow } from "@/hooks/use-loads";
import { DevolucoesListaModal } from "@/components/cargo/DevolucoesListaModal";
import { DevolucoesModal } from "@/components/cargo/DevolucoesModal";
import {
  countsTime,
  isAgendaLocked,
  isAwaitingRemessa,
  isFutureLoad,
  isStatusVisible,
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
import { DaysPager, useDaysPagination } from "@/components/cargo/Pagination";
import { msg } from "@/lib/messages";


export const Route = createFileRoute("/_authenticated/remessa")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: msg("Remessa | Cargas Fountain Agua Mineral LTDA") },
      { name: "description", content: msg("Importação de cargas e acompanhamento do dia em tempo real.") },
      { property: "og:title", content: msg("Remessa | Cargas Fountain Agua Mineral LTDA") },
      { property: "og:description", content: msg("Importação e acompanhamento de cargas.") },
    ],
  }),
  component: () => (
    <AccountShell>
      <Remessa />
    </AccountShell>
  ),
});

const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
const toISODia = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);

function Remessa() {
  const { data: range = [], days, sound } = useLoadsRange("remessa");
  const now = useNow();
  const today = todayISO();
  const [date, setDate] = useState(today);
  const [q, setQ] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [importText, setImportText] = useState(false);
  const [mb, setMb] = useState(false);
  const [devolucoesOpen, setDevolucoesOpen] = useState(false);
  const [devOpen, setDevOpen] = useState(false);
  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "pendente",
    "faturado",
    "impressa",
    "corte",
    "cancelada",
    "finalizada",
  ]);
  const byStatus = (l: CargoLoad) => isStatusVisible(l, selectedStatuses);
  const [awaitingOpen, setAwaitingOpen] = useState(false);
  const [histDias, setHistDias] = useState<DateRange | undefined>();
  const [histAberto, setHistAberto] = useState(false);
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

  const refDia = (l: CargoLoad) =>
  toISODia(new Date(l.linked_at ?? l.created_at));
  
  const todays = sortByStatusOrder(
    sortByReadiness(
      range.filter(
        (l) =>
          (showsInToday(l, today) || refDia(l) === today) &&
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

  const upcoming = sortByStatusOrder(
    range.filter((l) => isFutureLoad(l, today)),
  );
  const dayList = todays.filter(byStatus);
  const upcomingVisible = upcoming.filter(byStatus);
  const pendingsVisible = pendingsRemessa;
  const hojeIds = new Set(todays.map((l) => l.id));
const results = sortByStatusOrder(
  range.filter((l) => matchesSearch(l, q)),
  // Na busca, cargas de hoje vêm antes do histórico.
).sort((a, b) => Number(hojeIds.has(b.id)) - Number(hojeIds.has(a.id)));
  const dayLoads = range.filter((l) => l.load_date === date);
  const tile = (l: CargoLoad, inDayList = false) => {
  const locked = isFutureLoad(l, today) || isAgendaLocked(l);
const atrasada = l.load_date < today;
const daHoje = todays.some((t) => t.id === l.id);
return (
  <div className="space-y-1">
    {searching ? (
      <p
       className={cn("rounded px-2 py-1 text-xs font-bold", toneFor(l))}
      >
        {daHoje
          ? msg("Carga de hoje")
          : l.load_date > today
            ? msg("Próximos dias — não é de hoje")
            : msg("Histórico — não é de hoje")}
        {" • "}
        {br(l.load_date)}
        {daHoje && atrasada ? ` ${msg("(atrasada)")}` : ""}
      </p>
    ) : (
      inDayList &&
      atrasada && (
        <p className="px-1 text-xs font-semibold text-red-600">{msg("Previsto para")}{" "}{br(l.load_date)} {msg("(atrasada)")}</p>
      )
    )}
    <LoadTile
      load={l}
      profile="remessa"
      now={now}
      colored={l.load_date === today}
      showTime={countsTime(l, today)}
      onOpen={() => { if (!locked) setOpenId(l.id); }}
      className={cn(
  locked && "cursor-not-allowed opacity-55 saturate-50",
)}
aria-disabled={locked}
/>
      </div>
    );
  };
  const open = range.find((l) => l.id === openId) ?? null;

  const dayListIds = new Set(dayList.map((l) => l.id));
  const resultIds = new Set(results.map((l) => l.id));
  const awaitingHist = searching ? [] : sortByReadiness(range.filter((l) => isAwaitingRemessa(l)), today);
  const histDe = histDias?.from ? toISODia(histDias.from) : "";
  const histAte = histDias?.from ? toISODia(histDias.to ?? histDias.from) : "";
  const historyItems = histDe
    ? awaitingHist.filter((l) => l.load_date >= histDe && l.load_date <= histAte)
    : awaitingHist;
  const historyGroups: [string, CargoLoad[]][] = (() => {
    const m = new Map<string, CargoLoad[]>();
    historyItems.forEach((l) => m.set(l.load_date, [...(m.get(l.load_date) ?? []), l]));
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  })();

  const histPager = useDaysPagination(historyGroups.length);
  const historyPageGroups = historyGroups.slice(histPager.start, histPager.start + histPager.perPage);
  
  return (
    <div className="min-h-screen">
      <AppHeader profile="remessa">
        <HeaderActionsMenu>
        <DropdownMenuItem onSelect={() => setImportText(true)}>
          <ClipboardPaste className="h-4 w-4" /> {msg("Importar cargas")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setDevolucoesOpen(true)}>
          <PackageOpen className="h-4 w-4" /> {msg("Devoluções")}</DropdownMenuItem>
        <DropdownMenuItem onSelect={() => setMb(true)}>
          <PackagePlus className="h-4 w-4" /> {msg("Importar franquia")}</DropdownMenuItem>
        </HeaderActionsMenu>
      </AppHeader>
      <main className="mx-auto max-w-[1500px] space-y-5 p-4 md:p-6">
        <SearchBox
          value={q}
          onChange={setQ}
          onEnter={() => {
            void executarComandoBusca(q, range, undefined).then((executou) => {
              if (executou) setQ("");
            });
          }}
        />
        {(searching || todays.length > 0) && (
          <section>
            <div className="mb-2 flex items-center gap-2">
              <h2 className="font-display text-3xl font-bold uppercase">
                {searching ? msg("Resultados ({length})", { "length": results.length }) : msg("Cargas de hoje ({length})", { "length": dayList.length })}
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
              <p className="py-6 text-center text-muted-foreground">{msg("Nenhuma carga disponível para hoje!")}</p>
            )}
          </section>
        )}
        {!searching && upcomingVisible.length > 0 && (
          <section>
            <h2 className="mb-1 font-display text-3xl font-bold uppercase">{msg("Próximos dias (")}{upcomingVisible.length})</h2>
            <p className="mb-2 text-sm text-muted-foreground">
              {msg("Cargas previstas seguem bloqueadas até a importação")}</p>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {upcomingVisible.map((l) => <div key={l.id}>{tile(l)}</div>)}
            </div>
          </section>
        )}
        {/* Histórico de cargas previstas aguardando Remessa */}

        {!searching && (
          <section className="rounded-lg border border-border/70 p-4">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <h2 className="mr-auto font-display text-3xl font-bold uppercase">
                {msg("Histórico de cargas previstas aguardando Remessa")}</h2>
              <Popover open={histAberto} onOpenChange={setHistAberto}>
                <PopoverTrigger asChild>
                  <button
                    type="button"
                    aria-label={msg("Filtrar histórico por data")}
                    title={msg("Filtrar por data")}
                    className={cn(
                      "relative grid h-8 w-8 place-items-center rounded-md border bg-card transition hover:bg-muted",
                      histDias?.from && "border-primary text-primary",
                    )}
                  >
                    <Filter className="h-4 w-4" />
                  </button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto max-w-[calc(100vw-1.5rem)] p-0"
                  align="center"
                  sideOffset={6}
                  collisionPadding={12}
                >
                  <Calendar
                    mode="range"
                    locale={ptBR}
                    numberOfMonths={2}
                    showOutsideDays={false}
                    selected={histDias}
                    onSelect={setHistDias}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t p-2 text-xs">
                    <span className="text-muted-foreground">
                      {histDias?.from
                        ? msg("{formatado}{opcao}", { "formatado": br(histDe), "opcao": histAte !== histDe ? ` até ${br(histAte)}` : "" })
                        : msg("Todas as datas")}
                    </span>
                    <Button size="sm" variant="ghost" className="h-7 text-xs" onClick={() => setHistDias(undefined)}>
                      {msg("Limpar")}</Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
            <div className="space-y-5">
              {historyPageGroups.map(([dia, lista]) => (
                <div key={dia}>
                  <div className="mb-2 border-b pb-1 font-display text-[28px] font-bold capitalize">
                    {new Date(dia + "T12:00").toLocaleDateString("pt-BR", { weekday: "long", day: "2-digit", month: "2-digit", year: "numeric" })}
                    <span className="ml-2 text-sm font-normal normal-case text-muted-foreground">{lista.length} {msg("carga(s)")}</span>
                  </div>
                  <div className="flex gap-3 overflow-x-auto pb-3">
                    {lista.map((l) => (
                      <div key={l.id} className="w-80 shrink-0">
                        {tile(l)}
                      </div>
                    ))}
                  </div>
                </div>
              ))}
              {!historyGroups.length && (
  <p className="py-6 text-center text-sm text-muted-foreground">{msg("Nenhuma carga aguardando Remessa")}</p>
)}
</div>
<DaysPager
page={histPager.page}
totalPages={histPager.totalPages}
perPage={histPager.perPage}
onPage={histPager.setPage}
onPerPage={histPager.setPerPage}
/>
</section>
        )}

      </main>
      <AwaitingDialog
        profile="remessa"
        open={awaitingOpen}
        onOpenChange={setAwaitingOpen}
        loads={pendingsVisible}
        now={now}
      />
      <LoadModal load={open} onClose={() => setOpenId(null)} profile="remessa" />
      <ImportTextDialog open={importText} onOpenChange={setImportText} />
      <ImportMBDialog open={mb} onOpenChange={setMb} />
      <DevolucoesListaModal
        perfil="remessa"
        open={devolucoesOpen}
        onOpenChange={setDevolucoesOpen}
        onAddDevolucao={() => setDevOpen(true)}
      />
      <DevolucoesModal open={devOpen} onOpenChange={setDevOpen} />
    </div>
  );
}
