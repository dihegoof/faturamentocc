import { useEffect, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Eye, History, Mail, MessageSquare, Pencil, Trash2, Undo2, X } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fetchCatalog, fetchClientByCenter, fetchLoadDetail, softDeleteLoad } from "@/lib/cargo-api";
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
  statusLabel,
  type CargoLoad,
  type Profile,
} from "@/lib/cargo";
import { cn } from "@/lib/utils";
import { CopyValue } from "./CopyValue";
import { CteDialog } from "./CteDialog";
import { fetchEmailGroups } from "@/lib/email-groups-api";

type CatalogItem = Awaited<ReturnType<typeof fetchCatalog>>[number];

const fmt = (iso: string) =>
  new Date(iso).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });

// Colunas fixas da aba Femsa, na ordem do bloco (colunas B a I).
const FEMSA_COLUNAS = [
  { ijui: "92581", femsa: "92601" },
  { ijui: "", femsa: "92877" },
  { ijui: "92536", femsa: "92597" },
  { ijui: "92670", femsa: "92674" },
  { ijui: "92909", femsa: "92909" },
  { ijui: "92521", femsa: "92592" },
  { ijui: "92520", femsa: "92590" },
  { ijui: "92527", femsa: "92596" },
  { ijui: "92522", femsa: "92594" },
];

// Monta o bloco 18 x 9 da aba Femsa (texto separado por tab e quebra de linha).
function montarBlocoFemsa(
  load: CargoLoad,
  produtos: { code: string | null; boxes: number | string | null }[],
  catalog: CatalogItem[],
): string {
  const grade: string[][] = Array.from({ length: 18 }, () => Array<string>(9).fill(""));

  // Destino exatamente como está no banco (o PROCV diferencia maiúscula de minúscula).
  grade[1]![0] = load.destination ?? "";

  // Quantidade de paletes de cada produto, na coluna do produto (linha 10).
  const paletes = Array<number>(9).fill(0);
  for (const p of produtos) {
    const item = findCatalog(catalog, p.code);
    const codigos = [item?.sap_code, p.code].filter(Boolean).map(String);
    const idx = FEMSA_COLUNAS.findIndex((col) =>
      codigos.some((cod) => (col.ijui && col.ijui === cod) || col.femsa === cod),
    );
    if (idx < 0) continue;
    const porPalete = Number(item?.boxes_per_pallet ?? 0);
    if (porPalete > 0) paletes[idx]! += palletsFor(Number(p.boxes ?? 0), porPalete);
  }
  paletes.forEach((qtd, i) => {
    grade[9]![i + 1 - 1] = qtd > 0 ? String(qtd) : "";
  });

  // Transportadora (A) e placa com ED (F), linha 12.
  grade[11]![0] = load.carrier ?? "";
  grade[11]![5] = load.plate ? plateClipboard(load.plate) : "";

  // Ordem 1 e ordem 2 nas colunas G, H e I, linhas 16 e 17.
  const ordem1 = splitList(load.product_order)[0] ?? "";
  const ordem2 = splitList(load.pallet_order)[0] ?? "";
  [6, 7, 8].forEach((col) => {
    grade[15]![col] = ordem1;
    grade[16]![col] = ordem2;
  });

  return grade.map((linha) => linha.join("\t")).join("\n");
}

export function LoadModal({
  load,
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
  const isOpen = !!load;
  const originalLoad: CargoLoad | null =
    load && load.dt_original && load.dt_original !== load.dt
      ? { ...load, dt: load.dt_original, plate: load.plate_original ?? load.plate }
      : null;
  const showingOriginal = showOriginal && !!originalLoad;
  const contentRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);

  useEffect(() => setShowOriginal(false), [load?.id]);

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
  const { data: client } = useQuery({
    queryKey: ["client-by-center", centerCode],
    queryFn: () => fetchClientByCenter(centerCode),
    enabled: !!centerCode,
  });
  const fat = profile === "faturamento";
  const { data: catalog = [] } = useQuery({ queryKey: ["catalog"], queryFn: fetchCatalog, enabled: fat });
  const totalBoxes = data?.products.reduce((s, p) => s + Number(p.boxes ?? 0), 0) ?? 0;

  const historyItems = [...(data?.history ?? [])].sort(
    (a, b) => new Date(a.created_at).getTime() - new Date(b.created_at).getTime(),
  );

  const copiarPlanilha = () => {
    if (!load) return;
    const texto = montarBlocoFemsa(load, data?.products ?? [], catalog);
    void navigator.clipboard.writeText(texto);
    toast.success("Dados da carga copiados. Cole na aba Femsa.", { duration: 1500 });
  };

  return (
    <>
      {}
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
            showingOriginal && "border-destructive/30 bg-tone-corte/45",
          )}
        >
          {load && (
            <div key={showingOriginal ? "original" : "atual"} className="load-modal-turn space-y-4">
              {showingOriginal && originalLoad ? (
                <OriginalLoadView
                  load={originalLoad}
                  currentLoad={load}
                  products={data?.products ?? []}
                  catalog={catalog}
                  profile={profile}
                  customerCode={client?.customer_code}
                  clientName={client?.name}
                  isLoading={isLoading}
                  onBack={() => setShowOriginal(false)}
                />
              ) : (
              <>
              <DialogHeader>
                <DialogTitle className="rounded-md bg-secondary px-3 py-2.5 font-mono text-base font-semibold text-secondary-foreground">
                  <TitleLine load={load} profile={profile} onShowOriginal={() => setShowOriginal(true)} />
                </DialogTitle>
              </DialogHeader>
              <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                <span>Carga {load.load_number}</span>-
                <span>{new Date(load.load_date + "T12:00").toLocaleDateString("pt-BR")}</span>-
                <span>
                  {fat
                    ? [load.destination_code, load.destination].filter(Boolean).join(" ")
                    : cleanDestination(load.destination)}
                </span>
                <div className="ml-auto flex flex-wrap gap-2">
                  {fat && load.status === "impressa" && (
                    <Button size="sm" variant="outline" onClick={() => setCteOpen(true)}>
                      <Mail className="h-4 w-4" /> CT-e
                    </Button>
                  )}
                  <Button size="sm" variant="outline" onClick={() => setObsOpen(true)}>
                    <MessageSquare className="h-4 w-4" /> Observação
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setLogOpen(true)}>
                    <History className="h-4 w-4" /> Ações
                  </Button>
                  <Button
                    size="sm"
                    variant="outline"
                    className="text-destructive hover:text-destructive"
                    onClick={() => setDelOpen(true)}
                    title="Excluir carga"
                  >
                    <Trash2 className="h-4 w-4" /> Excluir
                  </Button>
                </div>
              </div>

              {load.observation && (
                <div className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm text-amber-950">
                  <span className="font-semibold">Observação: </span>
                  <span className="whitespace-pre-line break-words">{load.observation}</span>
                </div>
              )}

              <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
                <Field label="Placa">
                  <Correctable load={load} field="plate" editable={fat} />
                </Field>
                <Field label="Transporte">
                  <Correctable
                    load={load}
                    field="dt"
                    editable={fat}
                    {...(onDtChanged ? { onChanged: onDtChanged } : {})}
                    onShowOriginal={() => setShowOriginal(true)}
                  />
                </Field>
                <Field label="Cód. cliente">
                  <CopyValue value={client?.customer_code} label="Código do cliente" />
                </Field>
                <Field label="Pallets">
                  <CopyValue value={fmtNum(load.pallets)} label="Pallets" />
                </Field>

                <Field label="Transportadora">
                  <span className="flex flex-wrap items-center gap-1">
                    <CopyValue
                      value={load.carrier}
                      label="Transportadora"
                      className="font-mono"
                    />
                    {fat && (load.source ?? "").toUpperCase() !== "MB" && (
                      <button
                        type="button"
                        title="Trocar transportadora"
                        aria-label="Trocar transportadora"
                        onClick={() => setCarrierOpen(true)}
                        className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                      >
                        <Pencil className="h-3 w-3" />
                      </button>
                    )}
                  </span>
                </Field>

                <Field label="Origem">{load.origin || "—"}</Field>
                <Field label="Notas">
                  <CopyValue value={load.invoice_numbers ?? undefined} label="Notas fiscais" />
                </Field>
                {client && <Field label="Cliente">{client.name}</Field>}
              </dl>

              <section>
                <h3 className="mb-2 font-display text-lg font-bold">Produtos</h3>
                {isLoading ? (
                  <p className="text-sm text-muted-foreground">Carregando…</p>
                ) : data?.products.length ? (
                  <div className="overflow-x-auto rounded-md border">
                    <table className="w-full text-sm">
                      <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                        <tr>
                          <th className="p-2">{fat ? "Cód. SAP" : "ID prod."}</th>
                          <th className="p-2">Descrição</th>
                          <th className="p-2 text-right">Caixas</th>
                          <th className="p-2 text-right">Paletes</th>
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
                                    label="Código SAP e caixas"
                                  />
                                ) : (
                                  <CopyValue value={p.code} label="ID do produto" />
                                )}
                              </td>
                              <td className="p-2">
                                <CopyValue
                                  value={(fat && c?.short_name) || p.description}
                                  label="Descrição"
                                  strong={false}
                                />
                              </td>
                              <td className="p-2 text-right font-mono">
                                <CopyValue
                                  value={fmtNum(boxes)}
                                  copyText={String(boxes)}
                                  label="Quantidade"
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
                            Total
                          </td>
                          <td className="p-2 text-right font-mono">{fmtNum(totalBoxes)}</td>
                          <td className="p-2 text-right font-mono">{fmtNum(load.pallets)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="text-sm text-muted-foreground">Sem produtos cadastrados.</p>
                )}
              </section>

              {fat && <OrdersSection key={`o-${load.id}`} load={load} />}

              {fat ? (
                <StatusSection key={`s-${load.id}`} load={load} onDone={onClose} />
              ) : (
                load.status === "corte" &&
                load.corte_reason && (
                  <div className="rounded-md bg-destructive px-3 py-2 font-semibold text-destructive-foreground">
                    Erro: {load.corte_reason}
                  </div>
                )
              )}
              </>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={logOpen && !!load} onOpenChange={setLogOpen}>
        <DialogContent className="max-h-[85vh] max-w-lg overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Ações - carga {load?.load_number}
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
                        {fmt(h.created_at)} | Área: {h.profile}
                      </p>

                      {h.to_status && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-md border bg-muted/50 p-2">
                            <p className="text-xs font-medium text-muted-foreground">Status anterior</p>
                            <p className="mt-0.5 font-semibold">
                              {previousStatus ? statusLabel(previousStatus) : "Sem registro anterior"}
                            </p>
                          </div>
                          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2">
                            <p className="text-xs font-medium text-emerald-800">Novo status</p>
                            <p className="mt-0.5 font-semibold text-emerald-950">
                              {statusLabel(h.to_status)}
                            </p>
                          </div>
                        </div>
                      )}

                      {hasBeforeAfter && (
                        <div className="mt-3 grid gap-2 sm:grid-cols-2">
                          <div className="rounded-md border bg-muted/50 p-2">
                            <p className="text-xs font-medium text-muted-foreground">Antes</p>
                            <p className="mt-0.5 break-words font-mono text-sm">{beforeValue}</p>
                          </div>
                          <div className="rounded-md border border-emerald-200 bg-emerald-50 p-2">
                            <p className="text-xs font-medium text-emerald-800">Depois</p>
                            <p className="mt-0.5 break-words font-mono text-sm text-emerald-950">
                              {afterValue}
                            </p>
                          </div>
                        </div>
                      )}

                      {h.details && !hasBeforeAfter && (
                        <div className="mt-3 rounded-md bg-muted/50 p-2">
                          <p className="text-xs font-medium text-muted-foreground">
                            {h.to_status ? "Motivo ou observação" : "Detalhe da ação"}
                          </p>
                          <p className="mt-0.5 break-words text-sm">{h.details}</p>
                        </div>
                      )}
                    </article>
                  </li>
                );
              })
            ) : (
              <p className="text-sm text-muted-foreground">Nenhuma ação registrada para esta carga.</p>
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

function OriginalLoadView({
  load,
  currentLoad,
  products,
  catalog,
  profile,
  customerCode,
  clientName,
  isLoading,
  onBack,
}: {
  load: CargoLoad;
  currentLoad: CargoLoad;
  products: Awaited<ReturnType<typeof fetchLoadDetail>>["products"];
  catalog: CatalogItem[];
  profile: Profile;
  customerCode: string | null | undefined;
  clientName: string | undefined;
  isLoading: boolean;
  onBack: () => void;
}) {
  const fat = profile === "faturamento";
  const totalBoxes = products.reduce((sum, product) => sum + Number(product.boxes ?? 0), 0);

  return (
    <>
      <DialogHeader>
        <DialogTitle className="rounded-md bg-destructive/10 px-3 py-2.5 font-display text-xl text-destructive">
          Correção Carga {load.load_number}
        </DialogTitle>
      </DialogHeader>

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className="font-semibold">Dados anteriores à troca do transporte</span>
        <span className="text-muted-foreground">Transporte atual: {currentLoad.dt || "—"}</span>
        <Button type="button" size="sm" variant="outline" className="ml-auto" onClick={onBack}>
          <Undo2 className="h-4 w-4" /> Voltar aos dados atuais
        </Button>
      </div>

      <p className="rounded-md border border-destructive/20 bg-background/60 px-3 py-2 text-xs text-muted-foreground">
        Esta é uma consulta somente leitura. Para alterar a carga, volte aos dados atuais.
      </p>

      <dl className="grid grid-cols-2 gap-3 text-sm md:grid-cols-4">
        <Field label="Placa">
          <CopyValue value={load.plate} copyText={plateClipboard(load.plate)} label="Placa antiga" />
        </Field>
        <Field label="Transporte antigo">
          <span className="flex items-center gap-1">
            <CopyValue value={load.dt} label="Transporte antigo" className="font-mono" />
            <button
              type="button"
              title="Voltar aos dados atuais"
              aria-label="Voltar aos dados atuais"
              onClick={onBack}
              className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <Undo2 className="h-3.5 w-3.5" />
            </button>
          </span>
        </Field>
        <Field label="Cód. cliente">
          <CopyValue value={customerCode} label="Código do cliente" />
        </Field>
        <Field label="Pallets">
          <CopyValue value={fmtNum(load.pallets)} label="Pallets" />
        </Field>
        <Field label="Transportadora">{load.carrier || "—"}</Field>
        <Field label="Origem">{load.origin || "—"}</Field>
        <Field label="Notas">
          <CopyValue value={load.invoice_numbers} label="Notas fiscais" />
        </Field>
        {clientName && <Field label="Cliente">{clientName}</Field>}
      </dl>

      <section>
        <h3 className="mb-2 font-display text-lg font-bold">Produtos</h3>
        {isLoading ? (
          <p className="text-sm text-muted-foreground">Carregando…</p>
        ) : products.length ? (
          <div className="overflow-x-auto rounded-md border bg-background/60">
            <table className="w-full text-sm">
              <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
                <tr>
                  <th className="p-2">{fat ? "Cód. SAP" : "ID prod."}</th>
                  <th className="p-2">Descrição</th>
                  <th className="p-2 text-right">Caixas</th>
                  <th className="p-2 text-right">Paletes</th>
                </tr>
              </thead>
              <tbody>
                {products.map((product) => {
                  const item = findCatalog(catalog, product.code);
                  const sap = (fat && item?.sap_code) || product.code || "";
                  const boxes = Number(product.boxes ?? 0);
                  const pallets = item ? palletsFor(boxes, Number(item.boxes_per_pallet)) : 0;
                  return (
                    <tr key={product.id} className="border-t">
                      <td className="p-2 font-mono">
                        <CopyValue
                          value={sap}
                          copyText={fat ? sapClipboard(sap, boxes) : undefined}
                          label="Código do produto"
                        />
                      </td>
                      <td className="p-2">{(fat && item?.short_name) || product.description || "—"}</td>
                      <td className="p-2 text-right font-mono">{fmtNum(boxes)}</td>
                      <td className="p-2 text-right font-mono">{pallets ? fmtNum(pallets) : "—"}</td>
                    </tr>
                  );
                })}
                <tr className="border-t bg-muted/50 font-semibold">
                  <td className="p-2" colSpan={2}>Total</td>
                  <td className="p-2 text-right font-mono">{fmtNum(totalBoxes)}</td>
                  <td className="p-2 text-right font-mono">{fmtNum(load.pallets)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="text-sm text-muted-foreground">Sem produtos cadastrados.</p>
        )}
      </section>

      <section className="grid gap-3 rounded-md border bg-background/60 p-3 sm:grid-cols-3">
        <div>
          <div className="text-xs font-semibold uppercase text-muted-foreground">Ordem produto</div>
          <div className="mt-1 break-words font-mono text-sm">{load.product_order || "—"}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-muted-foreground">Ordem palete</div>
          <div className="mt-1 break-words font-mono text-sm">{load.pallet_order || "—"}</div>
        </div>
        <div>
          <div className="text-xs font-semibold uppercase text-muted-foreground">Notas fiscais</div>
          <div className="mt-1 break-words font-mono text-sm">{load.invoice_numbers || "—"}</div>
        </div>
      </section>

      <section className="rounded-md border bg-background/60 p-3">
        <h3 className="text-xs font-semibold uppercase text-muted-foreground">Observação</h3>
        <p className="mt-1 whitespace-pre-line break-words text-sm">{load.observation || "Sem observação."}</p>
      </section>
    </>
  );
}

function TitleLine({
  load,
  profile,
  onShowOriginal,
}: {
  load: CargoLoad;
  profile: Profile;
  onShowOriginal: () => void;
}) {
  const plate = normalizePlate(load.plate ?? "") || "—";
  const oldPlate = load.plate_original && load.plate_original !== load.plate ? load.plate_original : null;
  const oldDt = load.dt_original && load.dt_original !== load.dt ? load.dt_original : null;

  return (
    <span>
      {oldPlate && <s className="mr-1 opacity-50">{normalizePlate(oldPlate)}</s>}
      {plate}
      {profile === "faturamento" && (
        <>
          {" ED - "}
          {oldDt && (
            <span className="mr-1 inline-flex items-center gap-0.5">
              <s className="opacity-50">{dtSuffix(oldDt)}</s>
              <button
                type="button"
                title="Ver dados anteriores à troca do transporte"
                aria-label="Ver dados anteriores à troca do transporte"
                onClick={onShowOriginal}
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

function Field({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-md border p-2">
      <dt className="text-xs uppercase text-muted-foreground">{label}</dt>
      <dd className="mt-0.5 font-semibold">{children}</dd>
    </div>
  );
}

function Correctable({
  load,
  field,
  editable,
  onChanged,
  onShowOriginal,
}: {
  load: CargoLoad;
  field: "plate" | "dt";
  editable: boolean;
  onShowOriginal?: () => void;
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
      () => toast.success(`${label} corrigido com sucesso`),
      (e: Error) => toast.error(e.message),
    );
  };

  if (editing) {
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
          aria-label="Salvar correção"
        >
          <Check className="h-4 w-4" />
        </Button>
        <Button
          size="icon"
          variant="ghost"
          className="h-7 w-7"
          onClick={() => setEditing(false)}
          aria-label="Cancelar"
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
          {field === "dt" && onShowOriginal && (
            <button
              type="button"
              title="Ver dados anteriores à troca do transporte"
              aria-label="Ver dados anteriores à troca do transporte"
              onClick={onShowOriginal}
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
          title={`Carta de correção - ${label}`}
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
}: {
  label: string;
  value: string | null;
  onSave: (v: string | null) => Promise<void>;
  copyable?: boolean;
  copiarAmbas?: () => void;
}) {
  const items = splitList(value);
  const [draft, setDraft] = useState("");

  const commit = async (next: string[]) => {
    try {
      await onSave(joinList(next));
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const add = () => {
    const extra = splitList(draft);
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
            title="Copia as duas ordens (produto e palete), uma em cima da outra"
            aria-label="Copiar as duas ordens"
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
                title={`Copiar ${it}`}
                aria-label={`Copiar ${it}`}
                onClick={() => {
                  void navigator.clipboard.writeText(it);
                  toast.success(`${it} copiado com sucesso`, { duration: 1200 });
                }}
                className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
              >
                <Copy className="h-3 w-3" />
              </button>
            )}
            {it}
            <button
              type="button"
              aria-label={`Remover ${it}`}
              onClick={() => void commit(items.filter((x) => x !== it))}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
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
            const extra = splitList(t);
            if (extra.length) {
              void commit([...items, ...extra.filter((x) => !items.includes(x))]);
            }
          }}
          onBlur={add}
          className="min-w-16 flex-1 bg-transparent px-1 text-sm outline-none"
          aria-label={label}
        />
      </div>
    </div>
  );
}

function OrdersSection({ load }: { load: CargoLoad }) {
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
        label="Ordem produto"
        value={load.product_order}
        onSave={save("product_order", "Ordem produto")}
        copyable
        copiarAmbas={() => {
          const texto = [load.product_order, load.pallet_order]
            .map((v) => (v ?? "").trim())
            .join("\n");
          void navigator.clipboard.writeText(texto);
          toast.success("Ordens copiadas", { duration: 1500 });
        }}
      />
      <PillInput
        label="Ordem palete"
        value={load.pallet_order}
        onSave={save("pallet_order", "Ordem palete")}
        copyable
      />
      <PillInput label="Notas fiscais" value={load.invoice_numbers} onSave={save("invoice_numbers", "Notas")} />
    </section>
  );
}

type Choice = "pendente" | "faturado" | "impressa" | "corte" | "finalizada";

const CHOICES: { key: Choice; label: string; tone: string }[] = [
  { key: "faturado", label: "Faturada", tone: "bg-tone-faturado" },
  { key: "impressa", label: "Imp. ag. CT-e", tone: "bg-tone-impressa" },
  { key: "corte", label: "Erro", tone: "bg-tone-corte" },
  { key: "finalizada", label: "Finalizada", tone: "bg-tone-fin-com text-tone-fin-com-foreground" },
];

const currentChoice = (l: CargoLoad) => l.status as Choice;

function StatusSection({ load, onDone }: { load: CargoLoad; onDone: () => void }) {
  const update = useUpdateLoad();
  const current = currentChoice(load);
  const [errorMode, setErrorMode] = useState(false);
  const [other, setOther] = useState("");
  const isLockedFinal = (c: Choice) => current === "finalizada" && c !== "finalizada";

  const canLeavePending = () => {
    const precisaDados = load.status === "pendente" || isOverdue(load);
    if (!precisaDados) return true;
    const hasProductOrder = Boolean(load.product_order?.trim());
    const hasPalletOrder = Boolean(load.pallet_order?.trim());
    if (hasProductOrder && hasPalletOrder) return true;
    toast.error("A carga precisa conter dados relevantes para ter status alterados");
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
    toast.success(`Carga ${load.load_number}: finalizada ${exit ? "com" : "sem"} saída`);
  };

  const apply = (c: Choice, reason?: string) => {
    if (c === "pendente") return;
    if (!canLeavePending()) return;
    if (isLockedFinal(c)) {
      toast.error("Carga finalizada não pode ter retorno de estágio");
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
      toast.error(`Carga ${load.load_number}: ${e.message}`),
    );
    toast.success(`Carga ${load.load_number}: ${label}`);
    onDone();
  };

  return (
    <section className="space-y-2 border-t pt-3">
      <div className="flex flex-wrap justify-center gap-2">
        {CHOICES.map((c) => (
          <button
            key={c.key}
            type="button"
            onClick={() => {
              if (isLockedFinal(c.key)) {
                toast.error("Carga finalizada não pode ter retorno de estágio");
                return;
              }
              if (c.key === "corte") {
                if (canLeavePending()) setErrorMode(true);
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
          <span className="font-semibold">Saiu da unidade?</span>
          {([[true, "Com saída"], [false, "Sem saída"]] as const).map(([v, l]) => (
            <button
              key={l}
              type="button"
              onClick={() => void setExit(v)}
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
          <p className="text-sm font-semibold">Motivo:</p>
          <div className="flex flex-wrap gap-2">
            {CORTE_REASONS.map((r) => (
              <Button key={r} size="sm" variant="outline" onClick={() => apply("corte", r)}>
                {r}
              </Button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input placeholder="Outro motivo…" value={other} onChange={(e) => setOther(e.target.value)} />
            <Button disabled={!other.trim()} onClick={() => apply("corte", other.trim())}>
              Marcar erro
            </Button>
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
      toast.success(next ? "Observação salva com sucesso" : "Observação removida com sucesso");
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
            Observação - carga {load?.load_number}
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-2">
          <Label htmlFor="load-observation">Observação da carga</Label>
          <Textarea
            id="load-observation"
            value={value}
            onChange={(e) => setValue(e.target.value)}
            placeholder="Digite uma observação sobre esta carga…"
            rows={5}
            maxLength={2000}
            disabled={busy}
          />
          <p className="text-right text-xs text-muted-foreground">{value.length}/2000</p>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose} disabled={busy}>
            Cancelar
          </Button>
          <Button onClick={() => void save()} disabled={busy}>
            {busy ? "Salvando…" : "Salvar observação"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}

function DeleteDialog({
  load,
  onClose,
  onDone,
}: {
  load: CargoLoad | null;
  onClose: () => void;
  onDone: () => void;
}) {
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);

  async function confirmDelete() {
    if (!load) return;
    setBusy(true);
    try {
      await softDeleteLoad(load.id, "faturamento", reason.trim() || undefined);
      toast.success(`Carga ${load.load_number} excluída com sucesso`);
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
            Excluir carga {load?.load_number}
          </DialogTitle>
        </DialogHeader>
        <p className="text-sm text-muted-foreground">
          A carga será <strong>excluída</strong> do painel. Esta ação não pode ser desfeita.
        </p>
        <div className="space-y-1">
          <Label htmlFor="del-reason" className="text-xs">
            Motivo
          </Label>
          <Input
            id="del-reason"
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            className="h-9"
          />
        </div>
        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="destructive" disabled={busy} onClick={confirmDelete}>
            {busy ? "Excluindo…" : "Excluir carga"}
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
      toast.success(`Transportadora alterada com sucesso para ${selectedCarrier}`);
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
            Trocar transportadora
          </DialogTitle>
        </DialogHeader>

        <div className="space-y-1">
          <Label htmlFor="carrier-select" className="text-xs">
            Transportadora
          </Label>
          <select
            id="carrier-select"
            value={selectedCarrier}
            onChange={(e) => setSelectedCarrier(e.target.value)}
            className="h-9 w-full rounded-md border bg-background px-2 text-sm"
          >
            <option value="" disabled>
              Selecione uma transportadora
            </option>
            {carriers.map((carrier) => (
              <option key={carrier} value={carrier}>
                {carrier}
              </option>
            ))}
          </select>
        </div>

        <div className="flex justify-end gap-2">
          <Button variant="outline" onClick={close} disabled={busy}>
            Cancelar
          </Button>
          <Button
            onClick={() => void save()}
            disabled={busy || !selectedCarrier || selectedCarrier === currentCarrier}
          >
            {busy ? "Salvando…" : "Salvar"}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}