import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Eye, History, Mail, MessageSquare, Pencil, Trash2, Container, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fetchCatalog, fetchClientForLoad, fetchLoadDetail, softDeleteLoad, unlinkAgendaLoad } from "@/lib/cargo-api";
import { useUpdateLoad } from "@/hooks/use-loads";
import {
  CORTE_REASONS,
  cleanDestination,
  dtSuffix,
  findCatalog,
  fmtNum,
  isOverdue,
  joinList,
  palletsFor,
  plateClipboard,
  sapClipboard,
  splitList,
  normalizePlate,
  normalizeInvoiceNumbers,
  statusLabel,
  type CargoLoad,
  type Profile,
} from "@/lib/cargo";
import { cn } from "@/lib/utils";
import { CopyValue } from "./CopyValue";
import { CteDialog } from "./CteDialog";
import { PlateHistory } from "./PlateHistory";
import { fetchEmailGroups } from "@/lib/email-groups-api";
import { msg } from "@/lib/messages";


type CatalogItem = Awaited<ReturnType<typeof fetchCatalog>>[number];

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

const FEMSA_COLUNAS = [
  { item: "20", ijui: "92581", nome: "5 LTS", femsa: "92601", caixasPorPalete: 112 },
  { item: "-", ijui: "-", nome: "SPORT", femsa: "92877", caixasPorPalete: 144 },
  { item: "30", ijui: "92536", nome: "COPO", femsa: "92597", caixasPorPalete: 60 },
  { item: "10", ijui: "92670", nome: "PK 1,5", femsa: "92674", caixasPorPalete: 84 },
  { item: "80", ijui: "92909", nome: "COPO200", femsa: "92909", caixasPorPalete: 72 },
  { item: "60", ijui: "92521", nome: "1,5 S/G", femsa: "92592", caixasPorPalete: 112 },
  { item: "70", ijui: "92520", nome: "1,5 C/G", femsa: "92590", caixasPorPalete: 140 },
  { item: "40", ijui: "92527", nome: "500 S/G", femsa: "92596", caixasPorPalete: 168 },
  { item: "50", ijui: "92522", nome: "500 C/G", femsa: "92594", caixasPorPalete: 168 },
];

function montarGradeFemsa(
  load: CargoLoad,
  produtos: { code: string | null; boxes: number | string | null }[],
  catalog: CatalogItem[],
): string[][] {
  // Bloco da aba Femsa: 20 linhas x 9 colunas (C a K), colando na célula do número.
  const grade: string[][] = Array.from({ length: 20 }, () => Array<string>(9).fill(""));
  const letras = ["C", "D", "E", "F", "G", "H", "I", "J", "K"];
  const destino = (load.destination ?? "").replace(/"/g, '""');

  grade[0]![0] = String(load.load_number ?? "");
  grade[1]![0] = load.destination ?? "";
  // CNPJ (C) e VENDA (I), por PROCV no destino (lista da aba Códigos começa na linha 13).
  grade[2]![0] = `=PROCV("${destino}";Códigos!$B$13:$E$80;2;FALSO)`;
  grade[2]![6] = `=PROCV("${destino}";Códigos!$B$13:$E$80;4;FALSO)`;
  // Código do cliente (C).
  grade[3]![0] = `=PROCV("${destino}";Códigos!$B$13:$E$80;3;FALSO)`;
  // Whiter (C), código (I) e total de paletes (K, linha dos paletes = +8).
  grade[4]![0] = "-";
  grade[4]![6] = "=PROCV(INDIRETO(\"I\"&LIN()-2);Códigos!$H$37:$I$41;2;FALSO)";
  grade[4]![8] = "=SOMA(INDIRETO(\"C\"&(LIN()+8)&\":K\"&(LIN()+8)))";
  // Linhas 5 e 6: código IJUI / código do pallet (fórmulas quebradas na planilha).
  grade[5]![0] = "-";
  grade[6]![0] = "-";
  // Cabeçalho fixo dos produtos.
  FEMSA_COLUNAS.forEach((col, i) => {
    grade[7]![i] = col.item;
    grade[8]![i] = col.ijui;
    grade[9]![i] = col.nome;
    grade[10]![i] = col.femsa;
    // Caixas = paletes da linha de baixo x caixas por palete.
    grade[11]![i] = `=INDIRETO("${letras[i]}"&LIN()+1)*${col.caixasPorPalete}`;
  });

  // Quantidade de paletes de cada produto, na coluna do produto.
  const paletes = Array<number>(9).fill(0);
  for (const p of produtos) {
    const item = findCatalog(catalog, p.code);
    const codigos = [item?.sap_code, p.code].filter(Boolean).map(String);
    const idx = FEMSA_COLUNAS.findIndex((col) =>
      codigos.some((cod) => (col.ijui !== "-" && col.ijui === cod) || col.femsa === cod),
    );
    if (idx < 0) continue;
    const porPalete = Number(item?.boxes_per_pallet ?? 0) || FEMSA_COLUNAS[idx]!.caixasPorPalete;
    paletes[idx]! += palletsFor(Number(p.boxes ?? 0), porPalete);
  }
  paletes.forEach((qtd, i) => {
    grade[12]![i] = String(qtd);
  });

  // Transportadora (C) e placa com ED (H).
  grade[13]![0] = load.carrier ?? "";
  grade[13]![5] = load.plate ? plateClipboard(load.plate) : "";
  // Linha de fórmulas abaixo da transportadora/placa (código do cliente = LIN()-11).
  grade[14]![0] = "=PROCV(INDIRETO(\"C\"&LIN()-11);Códigos!BI:BK;3;0)";
  grade[14]![5] = "=PROCV(INDIRETO(\"C\"&LIN()-11);Intinerários!$E$2:$G$60;3;FALSO)";

  // Ordem produto (C) e Transporte (I); ordem palete (C) na linha de baixo.
  grade[17]![0] = splitList(load.product_order)[0] ?? "";
  grade[17]![6] = load.dt ?? "";
  grade[18]![0] = splitList(load.pallet_order)[0] ?? "";
  // Observações: a do app, ou o destino quando não houver.
  grade[19]![0] = load.observation?.trim() || load.destination || "";

  return grade;
}

/**
 * HTML do bloco com mesclagens e formatação parecida com a da aba Femsa,
 * para colar no Excel sem apagar cores, bordas e alinhamentos do bloco.
 */
function montarBlocoFemsaHtml(grade: string[][]): string {
  // [coluna inicial, colspan, rowspan?] de cada célula, linha a linha.
  const um = [[0, 1], [1, 1], [2, 1], [3, 1], [4, 1], [5, 1], [6, 1], [7, 1], [8, 1]] as [number, number, number?][];
  const spans: [number, number, number?][][] = [
    [[0, 9]],
    [[0, 9]],
    [[0, 6], [6, 3]],
    [[0, 9]],
    [[0, 6], [6, 2], [8, 1]],
    [[0, 9]],
    [[0, 9]],
    um, um, um, um, um, um,
    [[0, 5], [5, 4]],
    [[0, 5], [5, 4]],
    [[0, 9]],
    [[0, 9]],
    [[0, 3], [3, 3], [6, 3, 2]],
    [[0, 3], [3, 3]],
    [[0, 9]],
  ];
  const estilos = [
    "background:#FFFF00;font-weight:bold;font-size:14pt;text-align:center",
    "background:#BFBFBF;font-weight:bold;font-size:12pt;text-align:center",
    "background:#D9D9D9;text-align:center",
    "background:#D9D9D9;text-align:center",
    "background:#D9D9D9;text-align:center",
    "background:#D9D9D9;text-align:center",
    "background:#D9D9D9;text-align:center",
    "font-weight:bold;text-align:center",
    "text-align:center",
    "font-weight:bold;text-align:center",
    "text-align:center",
    "text-align:center",
    "font-weight:bold;text-align:center",
    "background:#BFBFBF;font-weight:bold;text-align:center",
    "text-align:center",
    "",
    "",
    "text-align:center",
    "text-align:center",
    "background:#BFBFBF;font-weight:bold;text-align:center",
  ];
  const esc = (v: string) =>
    v.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
  const larguras = [42, 61, 54, 49, 59, 44, 47, 44, 45];
  const colgroup = `<colgroup>${larguras.map((w) => `<col style="width:${w}pt">`).join("")}</colgroup>`;
  const linhas = spans.map((celulas, r) => {
    const tds = celulas.map(([col, colspan, rowspan]) => {
      const attrs = `${colspan > 1 ? ` colspan="${colspan}"` : ""}${rowspan ? ` rowspan="${rowspan}"` : ""}`;
      const style = `border:1pt solid #000;font-family:Arial;font-size:10pt;${estilos[r] ?? ""}`;
      return `<td${attrs} style="${style}">${esc(grade[r]![col] ?? "")}</td>`;
    });
    return `<tr style="height:15.75pt">${tds.join("")}</tr>`;
  });
  return `<table style="border-collapse:collapse">${colgroup}${linhas.join("")}</table>`;
}

export function LoadModal({
  load: loadProp,
  onClose,
  profile,
  loads = [],
  onDtChanged,
}: {
  load: CargoLoad | null;
  onClose: () => void;
  profile: Profile;
  loads?: CargoLoad[];

  onDtChanged?: (info: {
    oldDt: string;
    newDt: string;
    plate: string | null;
    carrier: string | null;
    load: CargoLoad;
  }) => void;
}) {
  const [logOpen, setLogOpen] = useState(false);
  const [cteOpen, setCteOpen] = useState(false);
  const [delOpen, setDelOpen] = useState(false);
  const [carrierOpen, setCarrierOpen] = useState(false);
  const [obsOpen, setObsOpen] = useState(false);
  const [showOriginal, setShowOriginal] = useState(false);
  const [plateHistoryOpen, setPlateHistoryOpen] = useState(false);
  const originalLoad: CargoLoad | null =
    loadProp && loadProp.dt_original && loadProp.dt_original !== loadProp.dt
      ? {
          ...loadProp,
          dt: loadProp.dt_original,
          plate: loadProp.plate_original ?? loadProp.plate,
          // No verso, os dois valores trocam de posição e o olho continua no mesmo campo.
          dt_original: loadProp.dt,
          plate_original: loadProp.plate_original ? loadProp.plate : null,
        }
      : null;
  const showingOriginal = showOriginal && !!originalLoad;
  // O card mostra os dados atuais; ao clicar no olho, mostra os anteriores sem poder editá-los.
  const load = showingOriginal && originalLoad ? originalLoad : loadProp;
  // Liquidação encerra a operação, mas o card completo continua disponível para consulta.
  const canEdit = !showingOriginal && !loadProp?.liquidated_at;
  const isOpen = !!load;
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => setShowOriginal(false), [load?.id]);

  useEffect(() => {
    if (canEdit) return;
    setCteOpen(false);
    setObsOpen(false);
    setDelOpen(false);
    setCarrierOpen(false);
  }, [canEdit]);

  useEffect(() => {
    if (!isOpen) return;
    const sync = () => {
      const mine = contentRef.current;
      const otherOpen = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].some(
        (d) => d !== mine && !mine?.contains(d),
      );
      if (mine) mine.inert = otherOpen;
      if (overlayRef.current) overlayRef.current.inert = otherOpen;
    };
    sync();
    const observer = new MutationObserver(sync);
    observer.observe(document.body, { childList: true, subtree: true });
    return () => observer.disconnect();
  }, [isOpen]);

  useEffect(() => {
    if (!isOpen) return;

    const html = document.documentElement;
    const body = document.body;
    const previousHtmlOverflow = html.style.overflow;
    const previousBodyOverflow = body.style.overflow;
    const scrollY = window.scrollY;

    html.style.overflow = "hidden";
    body.style.overflow = "hidden";

    return () => {
      html.style.overflow = previousHtmlOverflow;
      body.style.overflow = previousBodyOverflow;
      window.scrollTo(0, scrollY);
    };
  }, [isOpen]);

  const { data, isLoading } = useQuery({
    queryKey: ["load-detail", load?.id],
    queryFn: () => fetchLoadDetail(load!.id),
    enabled: !!load,
  });
  const centerCode = load?.destination_code ?? "";
  const destinationName = load?.destination ?? "";
  const { data: client } = useQuery({
    queryKey: ["client-for-load", centerCode, destinationName],
    queryFn: () => fetchClientForLoad(centerCode, destinationName),
    enabled: !!(centerCode || destinationName),
  });
  const fat = profile === "faturamento";
  const { data: catalog = [] } = useQuery({ queryKey: ["catalog"], queryFn: fetchCatalog, enabled: fat });
  const totalBoxes = data?.products.reduce((s, p) => s + Number(p.boxes ?? 0), 0) ?? 0;

  const historyItems = [...(data?.history ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

const copiarPlanilha = async () => {
  if (!load) return;
  const grade = montarGradeFemsa(load, data?.products ?? [], catalog);
  const texto = grade.map((linha) => linha.join("\t")).join("\n");
  try {
    // HTML com mesclagens para o Excel não desfazer as células mescladas do bloco.
    await navigator.clipboard.write([
      new ClipboardItem({
        "text/html": new Blob([montarBlocoFemsaHtml(grade)], { type: "text/html" }),
        "text/plain": new Blob([texto], { type: "text/plain" }),
      }),
    ]);
    toast.success(msg("Dados da carga copiados. Cole na aba Femsa."), { duration: 1500 });
  } catch {
    try {
      await navigator.clipboard.writeText(texto);
      toast.success(msg("Dados da carga copiados. Cole na aba Femsa."), { duration: 1500 });
    } catch {
      toast.error(msg("Não foi possível copiar"));
    }
  }
};

  return (
    <>
      <Dialog open={plateHistoryOpen && !!load} onOpenChange={setPlateHistoryOpen}>
        <DialogContent className="max-h-[75vh] max-w-sm overflow-y-auto">
          <DialogHeader><DialogTitle>{msg("Histórico de paletes")}</DialogTitle></DialogHeader>
          {load?.plate && <PlateHistory plate={load.plate} limit={50} />}
        </DialogContent>
      </Dialog>
      <Dialog open={!!load} onOpenChange={(o) => !o && onClose()} modal={false}>
        {load && (
          <div
            ref={overlayRef}
            className="fixed inset-0 z-40 bg-black/60 pointer-events-auto"
            aria-hidden="true"
          />
        )}
        <DialogContent
          ref={contentRef}
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => {
            const outrosAbertos = [...document.querySelectorAll<HTMLElement>('[role="dialog"]')].some(
              (d) => d !== contentRef.current,
            );
            if (outrosAbertos) e.preventDefault();
          }}
          onFocusOutside={(e) => e.preventDefault()}
          className={cn(
            "max-h-[92vh] max-w-3xl overflow-y-auto transition-colors",
            showingOriginal && "border-destructive/30 bg-tone-corte",
          )}
        >
          {load && (
            <div key={showingOriginal ? "original" : "atual"} className="load-modal-turn space-y-4">
              <>
              <DialogHeader>
                <DialogTitle className="rounded-md bg-secondary px-3 py-2.5 font-mono text-base font-semibold text-secondary-foreground">
                  <TitleLine
                    load={load}
                    profile={profile}
                    showingOriginal={showingOriginal}
                    onToggleOriginal={() => setShowOriginal((atual) => !atual)}
                  />
                </DialogTitle>
              </DialogHeader>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>{msg("Carga")}{" "}{load.load_number}</span>-
                <span>{new Date(load.load_date + "T12:00").toLocaleDateString("pt-BR")}</span>-
                <span>
                  {fat
                    ? [load.destination_code, load.destination].filter(Boolean).join(" ")
                    : cleanDestination(load.destination)}
                </span>
                <div className="ml-auto flex flex-wrap gap-2">
                  {canEdit && fat && load.status === "impressa" && (
                    <Button size="sm" variant="outline" onClick={() => setCteOpen(true)}>
                      <Mail className="h-4 w-4" /> {msg("CT-e")}</Button>
                  )}
                  {fat && load.status === "finalizada" && (
  <Button
    size="sm"
    variant="outline"
    disabled={!data}
    onClick={() => void copiarPlanilha()}
    title={msg("Copiar p/ planilha")}
  >
    <Copy className="h-4 w-4" /> {msg("Copiar p/ planilha")}</Button>
)}
                  {canEdit && (
                    <Button size="sm" variant="outline" onClick={() => setObsOpen(true)}>
                      <MessageSquare className="h-4 w-4" /> {msg("Observação")}</Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setLogOpen(true)}>
                    <History className="h-4 w-4" /> {msg("Ações")}</Button>
                  {canEdit && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="text-destructive hover:text-destructive"
                      onClick={() => setDelOpen(true)}
                      title={msg("Excluir carga")}
                    >
                      <Trash2 className="h-4 w-4" /> {msg("Excluir")}</Button>
                  )}
                </div>
              </div>

              {load.observation && (
                <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  <span className="font-semibold">{msg("Observação:")}{" "}</span>
                  <span className="whitespace-pre-line break-words">{load.observation}</span>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                <Field label={msg("Placa")}>
                  <Correctable load={load} field="plate" editable={fat && canEdit} />
                </Field>
                <Field label={msg("Transporte")}>
                  <Correctable
                    load={load}
                    field="dt"
                    editable={fat && canEdit}
                    {...(onDtChanged ? { onChanged: onDtChanged } : {})}
                    showingOriginal={showingOriginal}
                    onToggleOriginal={() => setShowOriginal((atual) => !atual)}
                  />
                </Field>
                <Field label={msg("Cód. cliente")}>
                  <CopyValue value={client?.customer_code} label={msg("Código do cliente")} />
                </Field>
                <Field label={msg("Pallets")} headerAction={!data?.products.length ? <button
                    type="button"
                    aria-label={msg("Ver histórico de paletes da placa")}
                    title={msg("Histórico de paletes da placa")}
                    disabled={!load.plate}
                    onClick={() => setPlateHistoryOpen(true)}
                    className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-40"
                  >
                    <Container className="h-3 w-3" />
                  </button> : null}>
                  <CopyValue value={fmtNum(load.pallets)} label={msg("Pallets")} />
                </Field>

                <Field label={msg("Transportadora")}>
                  <span className="flex flex-wrap items-center gap-1">
                    <CopyValue
                      value={load.carrier}
                      label={msg("Transportadora")}
                      className="font-mono"
                    />
                    {fat && canEdit && (load.source ?? "").toUpperCase() !== "MB" && (
                      <button
                        type="button"
                        title={msg("Trocar transportadora")}
                        aria-label={msg("Trocar transportadora")}
                        onClick={() => setCarrierOpen(true)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                </Field>

                <Field label={msg("Origem")}>{load.origin || "—"}</Field>
                <Field label={msg("Notas")}>
                  <CopyValue value={normalizeInvoiceNumbers(load.invoice_numbers)} label={msg("Notas fiscais")} />
                </Field>
                {client && <Field label={msg("Cliente")}>{client.name}</Field>}
              </dl>

              <section>
                <h3 className="mb-2 font-display text-lg font-bold">{msg("Produtos")}</h3>
                {isLoading ? (
                  <p className="text-sm text-muted-foreground">{msg("Carregando…")}</p>
                ) : data?.products.length ? (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="p-2">{fat ? msg("Cód. SAP") : msg("ID prod.")}</th>
                          <th className="p-2">{msg("Descrição")}</th>
                          <th className="p-2 text-right">{msg("Caixas")}</th>
                          <th className="p-2 text-right">
                            <span className="inline-flex items-center gap-1">
                            {msg("Paletes")}<button
                              type="button"
                              aria-label={msg("Ver histórico de paletes da placa")}
                              title={msg("Histórico de paletes da placa")}
                              disabled={!load.plate}
                              onClick={() => setPlateHistoryOpen(true)}
                              className="shrink-0 rounded p-0.5 text-muted-foreground hover:bg-muted disabled:opacity-40"
                            >
                              <Container className="h-3 w-3" />
                            </button>
                            </span>
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {data.products.map((p) => {
                          const c = findCatalog(catalog, p.code);
                          const sap = (fat && c?.sap_code) || p.code || "";
                          const boxes = Number(p.boxes ?? 0);
                          const pallets = c ? palletsFor(boxes, Number(c.boxes_per_pallet)) : 0;
                          return (
                            <tr key={p.id} className="border-t">
                              <td className="p-2 font-mono">
                                {fat ? (
                                  <CopyValue
                                    value={sap}
                                    copyText={sapClipboard(sap, boxes)}
                                    label={msg("Código SAP e caixas")}
                                  />
                                ) : (
                                  <CopyValue value={p.code} label={msg("ID do produto")} />
                                )}
                              </td>
                              <td className="p-2">
                                <CopyValue
                                  value={(fat && c?.short_name) || p.description}
                                  label={msg("Descrição")}
                                  strong={false}
                                />
                              </td>
                              <td className="p-2 text-right font-mono">
                                <CopyValue
                                  value={fmtNum(boxes)}
                                  copyText={String(boxes)}
                                  label={msg("Quantidade")}
                                />
                              </td>
                              <td className="p-2 text-right font-mono">
                                {pallets ? fmtNum(pallets) : "—"}
                              </td>
                            </tr>
                          );
                        })}
                        <tr className="border-t bg-muted/50 font-semibold">
                          <td className="p-2" colSpan={2}>
                            {msg("Total")}</td>
                          <td className="p-2 text-right font-mono">{fmtNum(totalBoxes)}</td>
                          <td className="p-2 text-right font-mono">{fmtNum(load.pallets)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">{msg("Sem produtos cadastrados.")}</p>
                )}
              </section>

              {fat && <OrdersSection key={`o-${load.id}`} load={load} editable={canEdit} />}

              {fat ? (
                <StatusSection
                  key={`s-${load.id}`}
                  load={load}
                  onDone={onClose}
                  editable={canEdit}
                />
              ) : (
                load.status === "corte" &&
                load.corte_reason && (
                  <div className="rounded-md bg-destructive px-3 py-2 font-semibold text-destructive-foreground">
                    {msg("Erro:")}{" "}{load.corte_reason}
                  </div>
                )
              )}
              </>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={logOpen && !!load} onOpenChange={setLogOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {msg("Ações - carga")}{" "}{load?.load_number}
            </DialogTitle>
          </DialogHeader>
          <ol className="relative space-y-3 border-l-2 border-sky-200 pl-4">
            {historyItems.length ? (
              [...historyItems].reverse().map((h) => {
                const index = historyItems.findIndex((item) => item.id === h.id);
                const previousStatus = [...historyItems.slice(0, index)]
                  .reverse()
                  .find((item) => item.to_status)?.to_status;

                const detailParts = String(h.details ?? "")
                  .split(/\s*(?:→|->)\s*/)
                  .filter(Boolean);
                const hasBeforeAfter = detailParts.length >= 2;
                const beforeValue = detailParts[0];
                const afterValue = detailParts.slice(1).join(" → ");

                return (
                  <li key={h.id} className="relative">
                    <span className="absolute -left-[1.4rem] top-4 h-3 w-3 rounded-full border-2 border-background bg-sky-600" />

                    <article className="rounded-lg border bg-card p-3 shadow-sm">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h3 className="font-semibold">{h.event}</h3>
                        {h.to_status && (
                          <span className="rounded-full bg-sky-100 px-2 py-0.5 text-xs font-semibold text-sky-800">
                            {statusLabel(h.to_status)}
                          </span>
                        )}
                      </div>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {fmt(h.created_at)} {msg("| Área:")}{" "}{h.profile}
                      </p>

                      {h.to_status && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-md border bg-muted/50 p-2">
                            <p className="text-xs font-medium text-muted-foreground">{msg("Status anterior")}</p>
                            <p className="mt-0.5 font-semibold">
                              {previousStatus ? statusLabel(previousStatus) : msg("Sem registro anterior")}
                            </p>
                          </div>
                          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2">
                            <p className="text-xs font-medium text-emerald-800">{msg("Novo status")}</p>
                            <p className="mt-0.5 font-semibold text-emerald-950">
                              {statusLabel(h.to_status)}
                            </p>
                          </div>
                        </div>
                      )}

                      {hasBeforeAfter && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-md border bg-muted/50 p-2">
                            <p className="text-xs font-medium text-muted-foreground">{msg("Antes")}</p>
                            <p className="mt-0.5 break-words font-mono text-sm">{beforeValue}</p>
                          </div>
                          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2">
                            <p className="text-xs font-medium text-emerald-800">{msg("Depois")}</p>
                            <p className="mt-0.5 break-words font-mono text-sm text-emerald-950">
                              {afterValue}
                            </p>
                          </div>
                        </div>
                      )}

                      {h.details && !hasBeforeAfter && (
                        <div className="mt-3 rounded-md bg-muted/50 p-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {h.to_status ? msg("Motivo ou observação") : msg("Detalhe da ação")}
                          </p>
                          <p className="mt-0.5 break-words text-sm">{h.details}</p>
                        </div>
                      )}
                    </article>
                  </li>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground">{msg("Nenhuma ação registrada para esta carga.")}</p>
            )}
          </ol>
        </DialogContent>
      </Dialog>

      <ObservationDialog
        load={obsOpen ? load : null}
        profile={profile}
        onClose={() => setObsOpen(false)}
      />

      <DeleteDialog
        load={delOpen ? load : null}
        profile={profile}
        onClose={() => setDelOpen(false)}
        onDone={() => {
          setDelOpen(false);
          onClose();
        }}
      />

      <CarrierDialog
        load={carrierOpen ? load : null}
        onClose={() => setCarrierOpen(false)}
      />

      {fat && (
        <CteDialog
          loads={cteOpen && load ? [load] : null}
          candidates={loads.filter((l) => l.status === "impressa")}
          onClose={() => setCteOpen(false)}
        />
      )}
    </>
  );
}

function TitleLine({
  load,
  profile,
  showingOriginal,
  onToggleOriginal,
}: {
  load: CargoLoad;
  profile: Profile;
  showingOriginal: boolean;
  onToggleOriginal: () => void;
}) {
  const plate = normalizePlate(load.plate ?? "") || "—";
  const eyeLabel = showingOriginal
    ? msg("Ver dados atuais da carga")
    : msg("Ver dados anteriores à troca do transporte");
  const oldPlate = load.plate_original && load.plate_original !== load.plate ? load.plate_original : null;
  const oldDt = load.dt_original && load.dt_original !== load.dt ? load.dt_original : null;

  return (
    <span>
      {oldPlate && <s className="mr-1 opacity-50">{normalizePlate(oldPlate)}</s>}
      {plate}
      {profile === "faturamento" && (
        <>
          {msg(" ED - ")}
          {oldDt && (
            <span className="mr-1 inline-flex items-center gap-0.5">
              <s className="opacity-50">{dtSuffix(oldDt)}</s>
              <button
                type="button"
                title={eyeLabel}
                aria-label={eyeLabel}
                onClick={onToggleOriginal}
                className="rounded p-0.5 opacity-70 hover:bg-muted hover:opacity-100"
              >
                <Eye className="h-3.5 w-3.5" />
              </button>
            </span>
          )}
          {dtSuffix(load.dt)}
        </>
      )}
      {" | "}
      {load.carrier || "—"}
    </span>
  );
}

function Field({ label, children, headerAction }: { label: string; children: React.ReactNode; headerAction?: React.ReactNode }) {
  return (
    <div className="rounded-md border p-2">
      <dt className="flex items-center gap-1 text-xs uppercase text-muted-foreground">{label}{headerAction}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  );
}

function Correctable({
  load,
  field,
  editable,
  onChanged,
  showingOriginal = false,
  onToggleOriginal,
}: {
  load: CargoLoad;
  field: "plate" | "dt";
  editable: boolean;
  showingOriginal?: boolean;
  onToggleOriginal?: () => void;
  onChanged?: (info: {
    oldDt: string;
    newDt: string;
    plate: string | null;
    carrier: string | null;
    load: CargoLoad;
  }) => void;
}) {
  const update = useUpdateLoad();
  const [editing, setEditing] = useState(false);
  const [value, setValue] = useState(load[field] ?? "");
  const origKey = field === "plate" ? "plate_original" : "dt_original";
  const original = load[origKey];
  const label = field === "plate" ? "Placa" : "DT";

  const save = () => {
    const next = field === "plate" ? normalizePlate(value) : value.replace(/\D/g, "");
    setEditing(false);
    if (!next || next === load[field]) return;

    if (field === "dt") {
      onChanged?.({
        oldDt: String(load.dt ?? ""),
        newDt: next,
        plate: load.plate ?? null,
        carrier: load.carrier ?? null,
        load,
      });
      return;
    }

    update(
      load,
      { [field]: next, [origKey]: original ?? load[field] } as Partial<CargoLoad>,
      `Carta de correção - ${label}`,
      "faturamento",
      `${load[field] || "—"} → ${next}`,
    ).then(
      () => toast.success(msg("{label} corrigido com sucesso", { "label": label })),
      (e: Error) => toast.error(e.message),
    );
  };

  if (editing && editable) {
    return (
      <span className="flex items-center gap-1">
        <Input
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          className="h-7 px-1.5 font-mono text-xs"
          onKeyDown={(e) => e.key === "Enter" && void save()}
        />
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={save}
          aria-label={msg("Salvar correção")}
        >
          <Check className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={() => setEditing(false)}
          aria-label={msg("Cancelar")}
        >
          <X className="h-4 w-4" />
        </Button>
      </span>
    );
  }

  return (
    <span className="flex flex-wrap items-center gap-1">
      {original && original !== load[field] && (
        <span className="inline-flex items-center gap-0.5">
          <s className="font-mono text-xs text-muted-foreground">{original}</s>
          {field === "dt" && onToggleOriginal && (
            <button
              type="button"
              title={showingOriginal ? msg("Ver dados atuais da carga") : msg("Ver dados anteriores à troca do transporte")}
              aria-label={showingOriginal ? msg("Ver dados atuais da carga") : msg("Ver dados anteriores à troca do transporte")}
              onClick={onToggleOriginal}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Eye className="h-3.5 w-3.5" />
            </button>
          )}
        </span>
      )}
      <CopyValue
        value={load[field]}
        copyText={field === "plate" ? plateClipboard(load.plate) : undefined}
        label={label}
        className="font-mono"
      />
      {editable && (
        <button
          type="button"
          title={msg("Carta de correção - {label}", { "label": label })}
          onClick={() => {
            setValue(load[field] ?? "");
            setEditing(true);
          }}
          className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
        >
          <Pencil className="h-3 w-3" />
        </button>
      )}
    </span>
  );
}

function PillInput({
  label,
  value,
  onSave,
  copyable = false,
  copiarAmbas,
  editable = true,
  normalize,
}: {
  label: string;
  normalize?: (value: string | null) => string | null;
  value: string | null;
  onSave: (v: string | null) => Promise<void>;
  copyable?: boolean;
  copiarAmbas?: () => void;
  editable?: boolean;
}) {
  const items = splitList(normalize ? normalize(value) : value);
  const [draft, setDraft] = useState("");

  const commit = async (next: string[]) => {
    try {
      await onSave(joinList(next));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const add = () => {
    const extra = splitList(normalize ? normalize(draft) : draft);
    setDraft("");
    if (extra.some((x) => !items.includes(x))) void commit([...items, ...extra]);
  };

  return (
    <div className="space-y-1">
      <div className="flex items-center gap-1">
        <Label className="text-xs">{label}</Label>
        {copiarAmbas && (
          <button
            type="button"
            title={msg("Copia as duas ordens (produto e palete), uma em cima da outra")}
            aria-label={msg("Copiar as duas ordens")}
            onClick={copiarAmbas}
            className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
          >
            <Copy className="h-3 w-3" />
          </button>
        )}
      </div>
      <div className="flex min-h-9 flex-wrap items-center gap-1 rounded-md border bg-background px-1.5 py-1">
        {items.map((it) => (
          <span
            key={it}
            className="flex items-center gap-1 rounded bg-primary/10 px-1.5 py-0.5 font-mono text-xs font-semibold"
          >
            {copyable && (
              <button
                type="button"
                title={msg("Copiar {it}", { "it": it })}
                aria-label={msg("Copiar {it}", { "it": it })}
                onClick={() => {
                  void navigator.clipboard.writeText(it);
                  toast.success(msg("{it} copiado com sucesso", { "it": it }), { duration: 1200 });
                }}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Copy className="h-3 w-3" />
              </button>
            )}
            {it}
            {editable && (
              <button
                type="button"
                aria-label={msg("Remover {it}", { "it": it })}
                onClick={() => void commit(items.filter((x) => x !== it))}
              >
                <X className="h-3 w-3" />
              </button>
            )}
          </span>
        ))}
        {editable ? (
          <input
            value={draft}
            onChange={(e) => setDraft(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" || e.key === ",") {
                e.preventDefault();
                add();
              }
            }}
            onPaste={(e) => {
              e.preventDefault();
              const t = e.clipboardData.getData("text");
              const extra = splitList(normalize ? normalize(t) : t);
              if (extra.length) {
                void commit([...items, ...extra.filter((x) => !items.includes(x))]);
              }
            }}
            onBlur={add}
            className="min-w-16 flex-1 bg-transparent px-1 text-sm outline-none"
            aria-label={label}
          />
        ) : (
          !items.length && <span className="px-1 text-sm text-muted-foreground">—</span>
        )}
      </div>
    </div>
  );
}

function OrdersSection({ load, editable = true }: { load: CargoLoad; editable?: boolean }) {
  const update = useUpdateLoad();

  const save =
    (field: "product_order" | "pallet_order" | "invoice_numbers", label: string) =>
      async (v: string | null) => {
        if (v === (load[field] ?? null)) return;
        await update(load, { [field]: v } as Partial<CargoLoad>, `${label} atualizada`, "faturamento", v ?? "—");
      };

  return (
    <section className="grid gap-3 rounded-md border p-3 sm:grid-cols-3">
      <PillInput
        label={msg("Ordem produto")}
        value={load.product_order}
        onSave={save("product_order", "Ordem produto")}
        copyable
        editable={editable}
        copiarAmbas={() => {
          const texto = [load.product_order, load.pallet_order]
            .map((v) => (v ?? "").trim())
            .join("\n");
          void navigator.clipboard.writeText(texto);
          toast.success(msg("Ordens copiadas"), { duration: 1500 });
        }}
      />
      <PillInput
        label={msg("Ordem palete")}
        value={load.pallet_order}
        onSave={save("pallet_order", "Ordem palete")}
        copyable
        editable={editable}
      />
      <PillInput
        label={msg("Notas fiscais")}
        value={load.invoice_numbers}
        onSave={save("invoice_numbers", "Notas")}
        normalize={normalizeInvoiceNumbers}
        copyable
        editable={editable}
      />
    </section>
  );
}

type Choice = "pendente" | "faturado" | "impressa" | "corte" | "finalizada";

const CHOICES: { key: Choice; label: string; tone: string }[] = [
  { key: "faturado", label: msg("Faturada"), tone: "bg-tone-faturado" },
  { key: "impressa", label: msg("Imp. ag. CT-e"), tone: "bg-tone-impressa" },
  { key: "corte", label: msg("Erro"), tone: "bg-tone-corte" },
  { key: "finalizada", label: msg("Finalizada"), tone: "bg-tone-fin-com text-tone-fin-com-foreground" },
];

const currentChoice = (l: CargoLoad) => l.status as Choice;

function StatusSection({
  load,
  onDone,
  editable = true,
}: {
  load: CargoLoad;
  onDone: () => void;
  editable?: boolean;
}) {
  const update = useUpdateLoad();
  const current = currentChoice(load);
  const [errorMode, setErrorMode] = useState(false);
  const [other, setOther] = useState("");
  const isLockedFinal = (c: Choice) => current === "finalizada" && c !== "finalizada";

  useEffect(() => {
    if (!editable) {
      setErrorMode(false);
      setOther("");
    }
  }, [editable]);

 const canLeavePending = () => {
  const precisaDados =
    load.status === "pendente" ||
    load.status === "corte" ||
    load.status === "erro_virada" ||
    isOverdue(load);
    if (!precisaDados) return true;
    const hasProductOrder = Boolean(load.product_order?.trim());
    const hasPalletOrder = Boolean(load.pallet_order?.trim());
    if (hasProductOrder && hasPalletOrder) return true;
    toast.error(msg("A carga precisa conter dados relevantes para ter status alterados"));
    return false;
  };

  const setExit = (exit: boolean) => {
    setErrorMode(false);
    setOther("");
    if (load.status === "finalizada" && load.has_exit === exit) return;
    update(
      load,
      { status: "finalizada", has_exit: exit, corte_reason: null },
      exit ? "Finalizada | com saída" : "Finalizada | sem saída",
      "faturamento",
    ).catch((e: Error) => toast.error(e.message));
    toast.success(msg("Carga {load_number}: finalizada {opcao} saída", {
      load_number: load.load_number,
      opcao: exit ? msg("com") : msg("sem"),
    }));
  };

 const apply = (c: Choice, reason?: string) => {
  if (c === "pendente") return;
  if (c !== "corte" && !canLeavePending()) return;
    if (isLockedFinal(c)) {
      toast.error(msg("Carga finalizada não pode ter retorno de estágio"));
      return;
    }
    if (c === current && c !== "corte") return;
    if (c === "finalizada") return setExit(false);
    if (c !== "corte") {
      setErrorMode(false);
      setOther("");
    }

    const patch: Partial<CargoLoad> =
      c === "corte"
        ? { status: "corte", corte_reason: reason ?? null }
        : { status: c, corte_reason: null, has_exit: null };

    if (c === "impressa" && !load.cte_received_at) {
      patch.cte_received_at = new Date().toISOString();
    }

    const label = CHOICES.find((x) => x.key === c)?.label ?? c;
    update(load, patch, `Status: ${label}`, "faturamento", reason).catch((e: Error) =>
      toast.error(msg("Carga {load_number}: {message}", { "load_number": load.load_number, "message": e.message })),
    );
    toast.success(msg("Carga {load_number}: {label}", { "load_number": load.load_number, "label": label }));
    onDone();
  };

  return (
    <section className="space-y-2 border-t pt-3">
      <div className="flex flex-wrap justify-center gap-2">
        {CHOICES.map((c) => (
          <button
            key={c.key}
            type="button"
            disabled={!editable}
            onClick={() => {
              if (!editable) return;
              if (isLockedFinal(c.key)) {
                toast.error(msg("Carga finalizada não pode ter retorno de estágio"));
                return;
              }
              if (c.key === "corte") {
                setErrorMode(true);
                return;
              }
              void apply(c.key);
            }}
            className={cn(
              "min-w-[8.5rem] rounded-md px-3 py-2 text-sm font-semibold transition",
              c.tone,
              current === c.key ? "ring-2 ring-foreground" : "opacity-70 hover:opacity-100",
            )}
          >
            {current === c.key && <Check className="mr-1 inline h-4 w-4" />}
            {c.label}
          </button>
        ))}
      </div>

      {current === "finalizada" && (
        <div className="flex flex-wrap items-center justify-center gap-2 rounded-md border p-2 text-sm">
          <span className="font-semibold">{msg("Saiu da unidade?")}</span>
          {([[true, msg("Com saída")], [false, msg("Sem saída")]] as const).map(([v, l]) => (
            <button
              key={l}
              type="button"
              disabled={!editable}
              onClick={() => {
                if (editable) void setExit(v);
              }}
              className={cn(
                "rounded-md px-3 py-1.5 font-semibold",
                v ? "bg-tone-fin-com text-tone-fin-com-foreground" : "bg-tone-fin-sem",
                (load.has_exit === true) === v
                  ? "ring-2 ring-foreground"
                  : "opacity-60 hover:opacity-100",
              )}
            >
              {(load.has_exit === true) === v && <Check className="mr-1 inline h-4 w-4" />}
              {l}
            </button>
          ))}
        </div>
      )}

      {errorMode && (
        <div className="space-y-2 rounded-md border border-destructive/40 p-3">
          <p className="text-sm font-semibold">{msg("Motivo:")}</p>
          <div className="flex flex-wrap gap-2">
            {CORTE_REASONS.map((r) => (
              <Button key={r} size="sm" variant="outline" onClick={() => apply("corte", r)}>
                {msg(r)}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input placeholder={msg("Outro motivo…")} value={other} onChange={(e) => setOther(e.target.value)} />
            <Button disabled={!other.trim()} onClick={() => apply("corte", other.trim())}>
              {msg("Marcar erro")}</Button>
          </div>
        </div>
      )}
    </section>
  );
}

function ObservationDialog({
  load,
  profile,
  onClose,
}: {
  load: CargoLoad | null;
  profile: Profile;
  onClose: () => void;
}) {
  const update = useUpdateLoad();
  const [value, setValue] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setValue(load?.observation ?? "");
  }, [load?.id, load?.observation]);

  const save = async () => {
    if (!load) return;

    const next = value.trim();
    const current = (load.observation ?? "").trim();

    if (next === current) {
      onClose();
      return;
    }

    setBusy(true);
    try {
      await update(
        load,
        { observation: next || null },
        next ? "Observação da carga atualizada" : "Observação da carga removida",
        profile,
        next || "Observação removida",
      );
      toast.success(next ? msg("Observação salva com sucesso") : msg("Observação removida com sucesso"));
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!load}
      onOpenChange={(open) => {
        if (!open && !busy) onClose();
      }}
    >
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {msg("Observação - carga")}{" "}{load?.load_number}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="load-observation">{msg("Observação da carga")}</Label>
          <Textarea
            id="load-observation"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder={msg("Digite uma observação sobre esta carga…")}
            rows={5}
            maxLength={2000}
            disabled={busy}
          />
          <p className="text-right text-xs text-muted-foreground">{value.length}{msg("/2000")}</p>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            {msg("Cancelar")}</Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? msg("Salvando…") : msg("Salvar observação")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  load,
  profile,
  onClose,
  onDone,
}: {
  load: CargoLoad | null;
  profile: Profile;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  // Pela Remessa, carga da agenda só desvincula e volta a aguardar a Remessa.
  // Pelo Faturamento (ou carga sem agenda), exclui e vai para "Cargas excluídas".
  const desvincular = profile === "remessa" && load?.source === "agenda" && !!load?.linked_at;

  async function confirmDelete() {
    if (!load) return;
    setBusy(true);
    try {
      if (desvincular) {
        await unlinkAgendaLoad(load, reason.trim() || undefined);
        toast.success(msg("Carga {load_number} desvinculada com sucesso", { "load_number": load.load_number }));
      } else {
        await softDeleteLoad(load.id, profile, reason.trim() || undefined);
        toast.success(msg("Carga {load_number} excluída com sucesso", { "load_number": load.load_number }));
      }
      onDone();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={!!load} onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
  {desvincular ? msg("Desvincular carga") : msg("Excluir carga")}{" "}{load?.load_number}
</DialogTitle>
</DialogHeader>
<p className="text-sm text-muted-foreground">
{desvincular
  ? msg("A vinculação com a agenda será removida e a carga volta a aguardar a Remessa.")
  : <>{msg("A carga será")}{" "}<strong>{msg("excluída")}</strong> {msg("do painel. Esta ação não pode ser desfeita.")}</>}
</p>
        <div className="space-y-1">
          <Label htmlFor="del-reason" className="text-xs">
            {msg("Motivo")}</Label>
          <Input
            id="del-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-9"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            {msg("Cancelar")}</Button>
        <Button variant="destructive" disabled={busy} onClick={confirmDelete}>
  {busy
    ? desvincular
      ? msg("Desvinculando…")
      : msg("Excluindo…")
    : desvincular
      ? msg("Desvincular carga")
      : msg("Excluir carga")}
</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function CarrierDialog({
  load,
  onClose,
}: {
  load: CargoLoad | null;
  onClose: () => void;
}) {
  const update = useUpdateLoad();
  const { data: groups = [] } = useQuery({
    queryKey: ["email-groups"],
    queryFn: fetchEmailGroups,
    enabled: !!load,
  });

  const currentCarrier = load?.carrier ?? "";
  const [selectedCarrier, setSelectedCarrier] = useState(currentCarrier);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setSelectedCarrier(currentCarrier);
  }, [load?.id, currentCarrier]);

  const carriers = [
    ...new Set([
      ...groups
        .filter((group) => group.kind === "carrier")
        .map((group) => group.name.trim())
        .filter(Boolean),
      ...(currentCarrier ? [currentCarrier] : []),
    ]),
  ].sort((a, b) => a.localeCompare(b, "pt-BR"));

  const close = () => {
    setSelectedCarrier("");
    onClose();
  };

  const save = async () => {
    if (!load || !selectedCarrier || selectedCarrier === currentCarrier) {
      close();
      return;
    }

    setBusy(true);
    try {
      await update(
        load,
        { carrier: selectedCarrier },
        "Transportadora alterada",
        "faturamento",
        `${currentCarrier || "—"} → ${selectedCarrier}`,
      );
      toast.success(msg("Transportadora alterada com sucesso para {selectedCarrier}", { "selectedCarrier": selectedCarrier }));
      close();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog
      open={!!load}
      onOpenChange={(open) => {
        if (!open) close();
      }}
    >
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle className="font-display text-xl">
            {msg("Trocar transportadora")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-1">
          <Label htmlFor="carrier-select" className="text-xs">
            {msg("Transportadora")}</Label>
          <select
            id="carrier-select"
            value={selectedCarrier}
            onChange={(e) => setSelectedCarrier(e.target.value)}
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          >
            <option value="" disabled>
              {msg("Selecione uma transportadora")}</option>
            {carriers.map((carrier) => (
              <option key={carrier} value={carrier}>
                {carrier}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close} disabled={busy}>
            {msg("Cancelar")}</Button>
          <Button
            onClick={() => void save()}
            disabled={busy || !selectedCarrier || selectedCarrier === currentCarrier}
          >
            {busy ? msg("Salvando…") : msg("Salvar")}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
