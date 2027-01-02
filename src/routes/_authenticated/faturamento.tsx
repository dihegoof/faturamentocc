import { createFileRoute } from "@tanstack/react-router";
import { useMemo, useState, useEffect } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle, CalendarPlus, Copy, Download, Filter, Mail, Truck } from "lucide-react";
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
import { Button } from "@/components/ui/button";
import { PlateHistory } from "@/components/cargo/PlateHistory";
import { AgendaImportDialog } from "@/components/cargo/AgendaImportDialog";
import { ListFilter } from "@/components/cargo/ListFilter";
import { AwaitingButton, AwaitingDialog } from "@/components/cargo/AwaitingDialog";
import { MbDtDialog } from "@/components/cargo/MbDtDialog";
import { LiquidationDialog } from "@/components/cargo/LiquidationDialog";
import { LiquidationPending } from "@/components/cargo/LiquidationPending";
import { useLoadLocks, useLoadsRange, useNow, useUpdateLoad } from "@/hooks/use-loads";
import { getCurrentUser } from "@/lib/auth";
import { agendaSyncOn, fetchClients, fetchHistoricoPaletesPorPlaca, type PlatePalletRow } from "@/lib/cargo-api";
import { fetchEmailGroups, fetchEmailMembers } from "@/lib/email-groups-api";
import { cteInitialChips, resolveRecipients, type RecipientChip } from "@/lib/recipients";
import { RecipientField } from "@/components/cargo/RecipientField";
import { cn } from "@/lib/utils";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { PackageOpen } from "lucide-react";
import { DaysPager, useDaysPagination } from "@/components/cargo/Pagination";
import { DevolucoesListaModal } from "@/components/cargo/DevolucoesListaModal";
import { DevolucoesModal } from "@/components/cargo/DevolucoesModal";
import {
  buildCteEmail,
  buildDtSwapEmail,
  carrierMatches,
  downloadCSV,
  formatPlateLine,
  countsTime,
  isAgendaLocked,
  isAwaitingRemessa,
  isFutureLoad,
  isStatusVisible,
  lockReason,
  needsMbDt,
  showsInToday,
  sortByReadiness,
  matchesSearch,
  minutesSince,
  statusLabel,
  todayISO,
  sortByStatusOrder,
  excedePaletesHistorico,
  normalizeInvoiceNumbers,
  type CargoLoad,
} from "@/lib/cargo";
import { msg } from "@/lib/messages";
import { currentUserMailtoHref } from "@/lib/cargo-email";


export const Route = createFileRoute("/_authenticated/faturamento")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: msg("Faturamento | Cargas Fountain Agua Mineral LTDA") },
      { name: "description", content: msg("Busca rápida por transporte, placa ou transportadora e processamento das cargas.") },
      { property: "og:title", content: msg("Faturamento | Cargas Fountain Agua Mineral LTDA") },
      { property: "og:description", content: msg("Painel operacional de faturamento de cargas.") },
    ],
  }),
  component: () => (
    <AccountShell>
      <Faturamento />
    </AccountShell>
  ),
});

const toISODia = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

const diaDeEntrada = (l: CargoLoad) =>
  toISODia(new Date(l.linked_at ?? l.created_at));

function Faturamento() {
  const { data: range = [], isLoading, sound } = useLoadsRange("faturamento");
  const now = useNow(1000);
  const update = useUpdateLoad();
  const { data: me } = useQuery({ queryKey: ["me-profile"], queryFn: getCurrentUser });
  const [openId, setOpenId] = useState<string | null>(null);
  const [q, setQ] = useState("");
  const [devolucoesOpen, setDevolucoesOpen] = useState(false);
  const [addDevolucaoOpen, setAddDevolucaoOpen] = useState(false);
  const [agendaOpen, setAgendaOpen] = useState(false);
  const [liqOpen, setLiqOpen] = useState(false);

  const [awaitingOpen, setAwaitingOpen] = useState(false);
  const [pendingOpen, setPendingOpen] = useState(false);
  const [histDias, setHistDias] = useState<DateRange | undefined>();
  const [histAberto, setHistAberto] = useState(false);
  const [larguraTela, setLarguraTela] = useState(() => (typeof window !== "undefined" ? window.innerWidth : 1200));
  useEffect(() => {
    const ajusta = () => setLarguraTela(window.innerWidth);
    window.addEventListener("resize", ajusta);
    return () => window.removeEventListener("resize", ajusta);
  }, []);
  const mesesFiltro = larguraTela < 760 ? 1 : 2;
  const [mbDtFor, setMbDtFor] = useState<CargoLoad | null>(null);
  const meName = me?.display_name ?? me?.email ?? "Faturamento";
  const [historico, setHistorico] = useState<Record<string, PlatePalletRow[]>>({});
  const placasKey = useMemo(
    () => [...new Set(range.map((l) => l.plate ?? "").filter(Boolean))].sort().join("|"),
    [range],
  );
  useEffect(() => {
    if (!placasKey) return;
    fetchHistoricoPaletesPorPlaca(placasKey.split("|"))
      .then(setHistorico)
      .catch(() => undefined);
  }, [placasKey, range]);

  const [selectedStatuses, setSelectedStatuses] = useState<string[]>([
    "pendente",
    "faturado",
    "impressa",
    "finalizada",
    "corte",
    "cancelada",
  ]);

  const { data: agendaOn = false } = useQuery({ queryKey: ["agenda-sync"], queryFn: agendaSyncOn });
  const [dtSwap, setDtSwap] = useState<{
    oldDt: string;
    newDt: string;
    plate: string | null;
    carrier: string | null;
    load: CargoLoad;
  } | null>(null);
  const locks = useLoadLocks(openId, me?.display_name || me?.email || "Faturamento");
  const today = todayISO();
  const open = range.find((l) => l.id === openId) ?? null;

  const { data: clients = [] } = useQuery({ queryKey: ["clients"], queryFn: fetchClients });

  /** Lista de "Cargas de hoje": a mesma regra da Remessa. */
  const todays = useMemo(
    () =>
      sortByStatusOrder(
        sortByReadiness(
          range.filter(
            (l) =>
              (showsInToday(l, today) || diaDeEntrada(l) === today) &&
              !isAwaitingRemessa(l),
          ),
          today,
        ),
      ),
    [range, today],
  );

  /** Pendências: só cargas de dia anterior que NÃO estão na lista de hoje e não têm saída registrada. */
  const pendings = useMemo(() => {
    const hojeIds = new Set(todays.map((l) => l.id));
    return sortByStatusOrder(
      sortByReadiness(
        range.filter(
          (l) =>
            !hojeIds.has(l.id) &&
            !isAgendaLocked(l) &&
            !isFutureLoad(l, today) &&
            l.status !== "cancelada" &&
            !(l.status === "finalizada" && l.has_exit === true) &&
            diaDeEntrada(l) < today,
        ),
        today,
      ),
    );
  }, [range, todays, today]);

  const awaiting = useMemo(() => range.filter((l) => isAgendaLocked(l)), [range]);

  const visibleToday = useMemo(
    () => todays.filter((load) => isStatusVisible(load, selectedStatuses)),
    [todays, selectedStatuses],
  );

  const visiblePendings = pendings;

  const historySorted = useMemo(
    () => sortByStatusOrder(sortByReadiness(range, today)),
    [range, today],
  );

  const results = useMemo(() => {
    if (!q.trim()) return visibleToday;
    const hojeIds = new Set(todays.map((l) => l.id));
    return sortByStatusOrder(
      range.filter(
        (load) =>
          matchesSearch(load, q) &&
          (isStatusVisible(load, selectedStatuses) || isAgendaLocked(load)),
      ),
      // Na busca, cargas de hoje vêm antes do histórico.
    ).sort((a, b) => Number(hojeIds.has(b.id)) - Number(hojeIds.has(a.id)));
  }, [range, q, todays, visibleToday, selectedStatuses]);

  const openLoad = (l: CargoLoad) => {
    setOpenId(l.id);
    if (needsMbDt(l)) setMbDtFor(l);
  };

  const registerExit = (l: CargoLoad) => {
    update(l, { has_exit: true }, "Saída registrada", "faturamento").catch((e: Error) => toast.error(e.message));
    toast.success(msg("{texto}: saída registrada com sucesso", {
      texto: l.plate ?? msg("Carga {load_number}", { load_number: l.load_number }),
    }));
  };

  const tile = (l: CargoLoad, inDayList = false) => {
    const locked = !!locks[l.id] || isAgendaLocked(l) || isFutureLoad(l, today);
    const atrasada = l.load_date < today;
    const buscando = !!q.trim();
    const daHoje = todays.some((t) => t.id === l.id);
    return (
      <div className="space-y-1">
        {buscando ? (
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
        <div className="flex items-start gap-1.5">
          <LoadTile
            load={l}
            profile="faturamento"
            now={now}
            lockedBy={locks[l.id]}
            colored={diaDeEntrada(l) === today}
            showTime={countsTime(l, today)}
            paletesAcima={excedePaletesHistorico(l.pallets, historico[l.plate ?? ""] ?? [], l)}
            onOpen={() => { if (!locked) openLoad(l); }}
            className={cn(
              "min-w-0 flex-1",
              locked && "cursor-not-allowed opacity-55 saturate-50",
            )}
            aria-disabled={locked}
          />
          {inDayList && (!buscando || daHoje) && l.status === "finalizada" && l.has_exit === false && (
            <button
              type="button"
              onClick={() => registerExit(l)}
              title={msg("Registrar saída da unidade")}
              aria-label={msg("Registrar saída de {texto}", { "texto": l.plate ?? l.load_number })}
              className="mt-1 shrink-0 rounded-full bg-tone-fin-com p-2 text-tone-fin-com-foreground shadow transition hover:scale-110"
            >
              <Truck className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>
    );
  };

  const exportDay = () =>
    downloadCSV(`cargas_${today}.csv`, todays.map((l) => ({
      Data: l.load_date, Carga: l.load_number, Placa: formatPlateLine(l), DT: l.dt,
      Transportadora: l.carrier, "Sigla destino": l.destination_code, Destino: l.destination,
      Pallets: l.pallets, "Ordem produto": l.product_order, "Ordem palete": l.pallet_order,
      Notas: l.invoice_numbers, Status: statusLabel(l.status),
      Saída: l.status === "finalizada" ? (l.has_exit === false ? "Não" : "Sim") : "", Erro: l.corte_reason,
    })));

  const exportLiquidacao = (): void => {
    const done = todays.filter((l) => l.status === "finalizada" && l.has_exit !== false);
    if (!done.length) {
      toast.info(msg("Nenhuma carga finalizada com saída na data de hoje"));
      return;
    }
    downloadCSV(`liquidacao_${today}.csv`, done.map((l) => ({
      Data: l.load_date, Carga: l.load_number, Placa: l.plate, DT: l.dt, Transportadora: l.carrier,
      "Ordem produto": l.product_order, "Ordem palete": l.pallet_order, Notas: l.invoice_numbers,
      Pallets: l.pallets, Saída: l.has_exit === false ? "Não" : "Sim",
      Finalizada: l.finalized_at ? new Date(l.finalized_at).toLocaleString("pt-BR") : "",
      "Tempo total (min)": l.finalized_at ? minutesSince(l.created_at, new Date(l.finalized_at).getTime()) : "",
    })));
  };

  const todayIds = new Set([...visibleToday, ...visiblePendings].map((l) => l.id));
  const resultIds = new Set(results.map((l) => l.id));
  const historyBase = q.trim()
    ? sortByStatusOrder(sortByReadiness(range.filter((l) => matchesSearch(l, q) && !resultIds.has(l.id) && !isFutureLoad(l, today) && !isAgendaLocked(l)), today))
    : historySorted.filter((l) => !todayIds.has(l.id) && !isFutureLoad(l, today) && !isAgendaLocked(l));
  const histDe = histDias?.from ? toISODia(histDias.from) : "";
  const histAte = histDias?.from ? toISODia(histDias.to ?? histDias.from) : "";
  const historyItems = histDe
    ? historyBase.filter((l) => l.load_date >= histDe && l.load_date <= histAte)
    : historyBase;
  const historyGroups: [string, CargoLoad[]][] = (() => {
    const m = new Map<string, CargoLoad[]>();
    historyItems.forEach((l) => m.set(l.load_date, [...(m.get(l.load_date) ?? []), l]));
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  })();

  const histPager = useDaysPagination(historyGroups.length);
  const historyPageGroups = historyGroups.slice(histPager.start, histPager.start + histPager.perPage);

  return (
    <div className="min-h-screen">
      <AppHeader profile="faturamento">
        <HeaderActionsMenu>
          <DropdownMenuItem onSelect={() => setLiqOpen(true)}>
            <Download className="h-4 w-4" /> {msg("Liquidação")}</DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDevolucoesOpen(true)}>
            <PackageOpen className="h-4 w-4" />
            {msg("Devoluções")}</DropdownMenuItem>
          {agendaOn && (
            <DropdownMenuItem onSelect={() => setAgendaOpen(true)}>
              <CalendarPlus className="h-4 w-4" /> {msg("Importar agenda")}</DropdownMenuItem>
          )}
        </HeaderActionsMenu>
      </AppHeader>
      <main className="mx-auto max-w-[1500px] space-y-6 p-4 md:p-6">
        <SearchBox
          value={q}
          onChange={setQ}
          onEnter={() => {
            void executarComandoBusca(q, range, meName).then((executou) => {
              if (executou) setQ("");
            });
          }}
        />
        <LiquidationPending user={meName} />

        <section>
          <div className="mb-2 flex items-center gap-2">
            <h2 className="font-display text-3xl font-bold uppercase">
              {q.trim()
                ? msg("Resultados ({length})", { "length": results.length })
                : msg("Cargas de hoje ({length})", { "length": results.length })}
            </h2>

            {!q.trim() && (
              <ListFilter
                loads={range}
                selectedStatuses={selectedStatuses}
                onSelectedStatusesChange={setSelectedStatuses}
              />
            )}

            <AwaitingButton
              loads={awaiting}
              onOpen={() => setAwaitingOpen(true)}
            />

            {visiblePendings.length > 0 && (
              <button
                type="button"
                onClick={() => setPendingOpen(true)}
                aria-label={msg("Pendências da virada: {length}", { "length": visiblePendings.length })}
                title={msg("Pendências: verificar")}
                className="relative grid h-8 w-8 place-items-center rounded-md border border-destructive bg-destructive/10 text-destructive transition hover:bg-destructive/20"
              >
                <AlertTriangle className="h-4 w-4" />
                <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-destructive text-[10px] font-bold text-destructive-foreground">
                  {visiblePendings.length}
                </span>
              </button>
            )}
          </div>

          {results.length ? (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-4">
              {results.map((l) => (
                <div key={l.id}>{tile(l, true)}</div>
              ))}
            </div>
          ) : (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {q.trim()
                ? msg("Nenhuma carga encontrada nos últimos 30 dias.")
                : selectedStatuses.length === 0
                  ? msg("Todos os status estão ocultos.")
                  : msg("Nenhuma carga para exibir hoje.")}
            </p>
          )}
        </section>

        {isLoading && <p className="text-muted-foreground">{msg("Carregando cargas…")}</p>}

        <section className="rounded-lg border border-border/70 p-4">
          <div className="mb-3 flex flex-wrap items-center gap-2">
            <h2 className="mr-auto font-display text-3xl font-bold uppercase">{msg("Histórico de cargas")}</h2>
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
                  numberOfMonths={mesesFiltro}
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
              <p className="py-6 text-center text-sm text-muted-foreground">{msg("Nenhuma carga")}</p>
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
      </main>

      <Dialog open={pendingOpen} onOpenChange={setPendingOpen}>
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl text-destructive">
              {msg("Pendências")}{" "}{visiblePendings.length > 0 && `(${visiblePendings.length})`}
            </DialogTitle>
          </DialogHeader>

          <p className="text-sm text-muted-foreground">
            {msg("Cargas pendentes de finalização, por favor verificar:")}</p>

          {visiblePendings.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {msg("Nenhuma pendência da virada.")}</p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {visiblePendings.map((l) => (
                <div key={l.id} className="flex items-start gap-1.5">
                  <LoadTile
                    load={l}
                    profile="faturamento"
                    now={now}
                    lockedBy={locks[l.id]}
                    colored
                    showTime={false}
                    paletesAcima={excedePaletesHistorico(l.pallets, historico[l.plate ?? ""] ?? [], l)}
                    onOpen={() => {
                      if (locks[l.id]) return;
                      setPendingOpen(false);
                      openLoad(l);
                    }}
                    className="min-w-0 flex-1"
                  />
                  {l.status === "finalizada" && l.has_exit === false && (
                    <button
                      type="button"
                      onClick={() => registerExit(l)}
                      title={msg("Registrar saída da unidade")}
                      aria-label={msg("Registrar saída de {texto}", { "texto": l.plate ?? l.load_number })}
                      className="mt-1 shrink-0 rounded-full bg-tone-fin-com p-2 text-tone-fin-com-foreground shadow transition hover:scale-110"
                    >
                      <Truck className="h-4 w-4" />
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <MbDtDialog
        load={mbDtFor}
        user={meName}
        onClose={() => setMbDtFor(null)}
      />
      <AwaitingDialog
        profile="faturamento"
        open={awaitingOpen}
        onOpenChange={setAwaitingOpen}
        loads={awaiting}
        now={now}
      />
      <LiquidationDialog
        open={liqOpen}
        onOpenChange={setLiqOpen}
        loads={range}
        user={meName}
        initialDate={today}
      />
      <DevolucoesListaModal
        perfil="faturamento"
        open={devolucoesOpen}
        onOpenChange={setDevolucoesOpen}
        onAddDevolucao={() => {
          setDevolucoesOpen(false);
          setAddDevolucaoOpen(true);
        }}
      />
      <DevolucoesModal
        open={addDevolucaoOpen}
        onOpenChange={setAddDevolucaoOpen}
      />
      <AgendaImportDialog
        open={agendaOpen}
        onOpenChange={setAgendaOpen}
        uploadedBy={meName}
      />
      {dtSwap && (
        <DtSwapDialog
          key={`${dtSwap.load.id}-${dtSwap.newDt}`}
          swap={dtSwap}
          onClose={() => setDtSwap(null)}
        />
      )}
      <LoadModal
        load={open}
        onClose={() => setOpenId(null)}
        profile="faturamento"
        loads={range}
        onDtChanged={(info) => setDtSwap(info)}
      />
    </div>
  );
}

function DtSwapDialog({
  swap,
  onClose,
}: {
  swap: { oldDt: string; newDt: string; plate: string | null; carrier: string | null; load: CargoLoad };
  onClose: () => void;
}) {
  const update = useUpdateLoad();
  const { data: groups } = useQuery({ queryKey: ["email-groups"], queryFn: fetchEmailGroups });
  const { data: members = [] } = useQuery({ queryKey: ["email-group-members"], queryFn: fetchEmailMembers });

  const [to, setTo] = useState<RecipientChip[]>([]);
  const [cc, setCc] = useState<RecipientChip[]>([]);
  const [initDone, setInitDone] = useState(false);
  const [cteAuto, setCteAuto] = useState(false);
  const [motivo, setMotivo] = useState("faturamento inverter SKU");
  const [nfs, setNfs] = useState(swap.load.invoice_numbers ?? "");
  const [mencaoEscolhida, setMencaoEscolhida] = useState("");
  const [busy, setBusy] = useState(false);
  const [mailSent, setMailSent] = useState(false);

  useEffect(() => {
    if (initDone || !groups) return;
    const ini = cteInitialChips(groups, swap.carrier);
    setTo(ini.to);
    setCc(ini.cc);
    setInitDone(true);
  }, [groups, initDone, swap.carrier]);

  const grupoId = (nome: string) => groups?.find((g) => g.name.toUpperCase() === nome)?.id;
  const primeiroDo = (nome: string) => members.find((m) => m.group_id === grupoId(nome))?.email ?? "";
  const grupoTransp = groups?.find((g) => g.kind === "carrier" && carrierMatches(g.name, swap.carrier));
  const contatosTransp = members.filter((m) => m.group_id === grupoTransp?.id).map((m) => m.email);
  const mencaoTransportadora = mencaoEscolhida || contatosTransp[0] || "";
  const mencaoTorre = primeiroDo("TORRE");
  const mencaoAbastecimento = primeiroDo("ABASTECIMENTO");

  const { subject, body } = buildDtSwapEmail({
    oldDt: swap.oldDt,
    newDt: swap.newDt,
    plate: swap.plate,
    carrier: swap.carrier,
    cteAuto,
    motivo,
    nfs: normalizeInvoiceNumbers(nfs) ?? "",
    mencaoTransportadora,
    mencaoTorre,
    mencaoAbastecimento,
  });

  const toEmails = resolveRecipients(to, members);
  const ccEmails = resolveRecipients(cc, members);
  const semDestino = toEmails.length === 0;

  const openMail = async () => {
    try {
      window.location.href = await currentUserMailtoHref(toEmails, ccEmails, subject, body);
      setMailSent(true);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const confirmSwap = async () => {
    setBusy(true);
    try {
      await update(
        swap.load,
        { dt: swap.newDt, dt_original: swap.oldDt } as Partial<CargoLoad>,
        "Troca de DT",
        "faturamento",
        `${swap.oldDt || "—"} → ${swap.newDt}`,
      );
      toast.success(msg("Transporte alterado com sucesso de {texto} para {newDt}", { "texto": swap.oldDt || "—", "newDt": swap.newDt }));
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  const copiar = async () => {
    try {
      await navigator.clipboard.writeText(`Assunto: ${subject}\n\n${body}`);
      toast.success(msg("Mensagem copiada com sucesso"));
    } catch {
      toast.error(msg("Não foi possível copiar"));
    }
  };

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent overlayClassName="z-[75]" className="z-[80] max-h-[92vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{msg("Troca de transporte")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-2 text-sm">
          <div>
            <div className="font-semibold">{msg("Para")}</div>
            <RecipientField value={to} onChange={setTo} members={members} placeholder={msg("Digite um e-mail ou grupo")} />
            {semDestino && (
              <p className="mt-1 text-xs font-semibold text-destructive">
                {msg("Nenhum e-mail para \"")}{swap.carrier ?? "—"}{msg("\". Cadastre o grupo da transportadora no Painel.")}</p>
            )}
          </div>

          <div>
            <div className="font-semibold">{msg("Cc")}</div>
            <RecipientField value={cc} onChange={setCc} members={members} placeholder={msg("Digite um e-mail ou grupo")} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <label className="flex items-center gap-2 text-sm">
              <Checkbox checked={cteAuto} onCheckedChange={(v) => setCteAuto(v === true)} />
              {msg("CT-e automático?")}</label>
            <div className="space-y-1">
              <Label className="text-xs">{msg("Menção da transportadora")}</Label>
              <select
                value={mencaoEscolhida}
                onChange={(e) => setMencaoEscolhida(e.target.value)}
                className="h-9 w-full rounded-md border bg-background px-2 text-sm"
              >
                <option value="">{contatosTransp[0] ?? msg("Nenhum cadastrado")}</option>
                {contatosTransp.map((email) => (
                  <option key={email} value={email}>{email}</option>
                ))}
              </select>
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{msg("Notas fiscais")}</Label>
              <Input value={nfs} onChange={(e) => setNfs(e.target.value)} onBlur={() => setNfs(normalizeInvoiceNumbers(nfs) ?? "")} className="h-9" />
            </div>
            <div className="space-y-1">
              <Label className="text-xs">{msg("Motivo")}</Label>
              <Input value={motivo} onChange={(e) => setMotivo(e.target.value)} className="h-9" />
            </div>
          </div>

          <div className="space-y-1">
            <Label className="text-xs">{msg("Assunto")}</Label>
            <Input value={subject} readOnly className="h-9" />
          </div>

          <div className="space-y-1">
            <Label className="text-xs">{msg("Mensagem")}</Label>
            <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg border bg-muted p-3 text-sm">
              {body}
            </pre>
          </div>
        </div>

        <DialogFooter className="flex-wrap gap-2 justify-end">
          <Button variant="outline" onClick={copiar} disabled={busy}>
            <Copy className="mr-1 h-4 w-4" /> {msg("Copiar mensagem")}</Button>
          <Button variant="outline" onClick={openMail} disabled={busy}>
            <Mail className="mr-1 h-4 w-4" /> {msg("Abrir no Outlook")}</Button>
          <Button onClick={confirmSwap} disabled={busy || !mailSent}>
            {busy ? msg("Alterando…") : msg("Confirmar que solicitei")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
