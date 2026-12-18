import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertTriangle } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import {
  agendaDestinationWarning,
  buildImportEmail,
  checkBoxes,
  fmtNum,
  parseCargoText,
  formatPlateLine,
  validateLoadDestination,
  type ParsedLoad,
} from "@/lib/cargo";
import { agendaSyncOn, fetchCatalog, fetchClients, importLoads } from "@/lib/cargo-api";
import { ImportProgress } from "@/components/cargo/ImportProgress";
import { fetchEmailGroups, fetchEmailMembers } from "@/lib/email-groups-api"
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { msg } from "@/lib/messages";
import { currentUserMailtoHref } from "@/lib/cargo-email";


export function ImportTextDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  type Linha = ParsedLoad & {
    duplicate: boolean;
    linked: boolean;
    ehVinculo: boolean;
    blockReason: string | null;
  };
  const [review, setReview] = useState<Linha[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [analyzing, setAnalyzing] = useState(false);
  const [saving, setSaving] = useState(false);
  /** Progresso da importação: {feito, total}. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const { data: groups = [] } = useQuery({ queryKey: ["email-groups"], queryFn: fetchEmailGroups });
  const { data: members = [] } = useQuery({ queryKey: ["email-group-members"], queryFn: fetchEmailMembers });

  const analyze = async () => {
    const { loads, errors } = parseCargoText(text);
    setErrors(errors);
    if (!loads.length) {
      setReview([]);
      return;
    }
    setAnalyzing(true);
    try {
      const dts = [...new Set(loads.map((l) => l.dt).filter(Boolean))];
      const [existingResult, catalog, clients, agendaOn] = await Promise.all([
        supabase
          .from("cargo_loads")
          .select("load_date, load_number, dt, destination, destination_code")
          .in("load_number", loads.map((l) => l.load_number))
          .is("deleted_at", null),
        fetchCatalog().catch(() => []),
        fetchClients(),
        agendaSyncOn().catch(() => false),
      ]);
      if (existingResult.error) throw existingResult.error;
      const data = existingResult.data ?? [];
      const agendaResult = agendaOn && dts.length
        ? await supabase
          .from("cargo_loads")
          .select("load_date, load_number, dt, destination, destination_code")
          .in("dt", dts)
          .eq("source", "agenda")
          .eq("status", "pendente_remessa")
          .is("deleted_at", null)
        : null;
      if (agendaResult?.error) throw agendaResult.error;
      const agendaData = agendaResult?.data ?? [];

      loads.forEach((l) => l.warnings.push(...checkBoxes(l.products, catalog.map((c) => ({ ...c, boxes_per_pallet: Number(c.boxes_per_pallet) })))));
      const dtsDaRemessa = new Set(
        data.filter((d) => d.dt).map((d) => d.dt as string),
      );
      const existing = new Set(
        data
          .filter((d) => !dtsDaRemessa.has(d.dt ?? ""))
          .map((d) => `${d.load_date}|${d.load_number}`),
      );
      const agendaByDt = new Map(
        agendaData.filter((d) => d.dt).map((d) => [d.dt as string, d]),
      );
      setReview(
        loads.map((l) => {
          const duplicate = existing.has(`${l.load_date}|${l.load_number}`);
          const agenda = !duplicate && l.dt ? agendaByDt.get(l.dt) : undefined;
          const ehVinculo = !!agenda;
          const destinationCheck = validateLoadDestination(l, clients);
          const destinationWarning = destinationCheck.client && agenda
            ? agendaDestinationWarning(l, agenda)
            : null;
          return {
            ...l,
            warnings: [...l.warnings, ...(destinationWarning ? [destinationWarning] : [])],
            duplicate,
            ehVinculo,
            linked: ehVinculo,
            blockReason: destinationCheck.error,
          };
        }),
      );
    } catch (e) {
      setReview(null);
      toast.error(msg("Não foi possível validar os destinos: {message}", { "message": (e as Error).message }));
    } finally {
      setAnalyzing(false);
    }
  };

  const save = async () => {
    if (!review) return;
    setSaving(true);
    try {
      const pendentes = review.filter((l) => !l.duplicate && !l.blockReason);
      const result = await importLoads(pendentes, "texto", "remessa", {
        onProgress: (done, total) => setProgress({ done, total }),
      });
      const { inserted, linked, skipped, bloqueadas, warnings } = result;
      warnings.slice(0, 5).forEach((w) => toast.warning(w, { duration: 8000 }));
      if (!inserted && !linked && bloqueadas.length) {
        toast.error(msg("Importação não liberada. Corrija o centro e o destino indicados."));
        return;
      }
      toast.success(
        msg("{inserted} importada(s) ", { "inserted": inserted }) +
        (linked ? msg(" | porém {linked} vinculada(s) à agenda", { "linked": linked }) : "") +
        (skipped.length ? msg(" e {length} ignorada(s)", { "length": skipped.length }) : "") +
        (bloqueadas.length ? msg(" | {length} bloqueada(s)", { "length": bloqueadas.length }) : ""),
      );
      const fresh = pendentes.filter((l) => !bloqueadas.includes(l.load_number));
      if ((inserted || linked) && fresh.length) {
        const grupoFaturamento = groups.find((g) => g.name.trim().toLocaleLowerCase("pt-BR") === "faturamento");
        const grupoRemessa = groups.find((g) => g.name.trim().toLocaleLowerCase("pt-BR") === "remessa");
        const to = members.filter((m) => m.group_id === grupoFaturamento?.id).map((m) => m.email);
        const cc = members.filter((m) => m.group_id === grupoRemessa?.id).map((m) => m.email);
        const catalogo = await fetchCatalog().catch(() => []);
        const porPallet = (code: string) => {
          const n = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();
          const c = catalogo.find((x) => n(x.code) === n(code) || n(x.sap_code) === n(code));
          return Number(c?.boxes_per_pallet ?? 0);
        };
        const paraEmail = fresh.map((l) => ({
          ...l,
          products: l.products.map((p) => {
            const per = porPallet(p.code);
            const pal = Number(p.pallets ?? 0);
            return per > 0 && pal > 0 ? { ...p, boxes: Math.round(pal * per) } : p;
          }),
        }));
        const mail = buildImportEmail(paraEmail);
        if (!to.length) {
          toast.warning(msg("Nenhum email do faturamento encontrado, por favor contacte um administrador,"));
        } else {
          try {
            window.location.href = await currentUserMailtoHref(to, cc, mail.subject, mail.body);
          } catch {
            toast.warning(msg("A carga foi importada, mas não consegui preparar o e-mail"));
          }
        }
      }
      qc.invalidateQueries({ queryKey: ["loads"] });
      setText("");
      setReview(null);
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
      setProgress(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {msg("Importar cargas")}</DialogTitle>
        </DialogHeader>
        {progress ? (
          <ImportProgress done={progress.done} total={progress.total} />
        ) : !review ? (
          <>
            <p className="text-sm text-muted-foreground">{msg("Insira as linhas de cargas para importação")}</p>
            <Textarea
              rows={12}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder={msg("Digite nesse campo...")}
              className="font-mono text-xs"
            />
            <DialogFooter>
              <Button onClick={analyze} disabled={!text.trim() || analyzing}>
                {analyzing ? msg("Analisando…") : msg("Analisar")}
              </Button>
            </DialogFooter>
          </>
        ) : (
          <>
            {errors.map((e) => (
              <div key={e} className="rounded bg-destructive/10 p-2 text-sm text-destructive">
                {e}
              </div>
            ))}
            {review.some((l) => l.blockReason) && (
              <div className="rounded-md border border-destructive/40 bg-destructive/10 p-3 text-sm font-semibold text-destructive">
                {msg("Há carga(s) bloqueada(s). Elas não serão gravadas; corrija o centro ou o nome do destino.")}</div>
            )}
            <div className="space-y-2">
              {review.map((l) => (
                <div
                  key={l.load_number}
                  className={`rounded-md border p-3 ${l.blockReason ? "border-destructive bg-destructive/5" : l.duplicate ? "opacity-60" : ""}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-lg font-bold">{msg("Carga")}{" "}{l.load_number}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {l.load_date.split("-").reverse().join("/")}
                      </span>
                    </div>
                    {l.blockReason ? (
                      <span className="rounded bg-destructive px-2 py-0.5 text-xs font-semibold text-destructive-foreground">
                        {msg("Importação bloqueada")}</span>
                    ) : l.duplicate ? (
                      <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">
                        {msg("Ignorada por já existir!")}</span>
                    ) : l.ehVinculo ? (
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">
                        {msg("Vinculada à agenda")}</span>
                    ) : (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                        {msg("Nova")}</span>
                    )}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {formatPlateLine(l, "remessa")}
                    {l.dt ? msg(" | Transporte {dt}", { "dt": l.dt }) : ""}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {l.origin} → {l.destination_code ? msg("{destination_code} ", { "destination_code": l.destination_code }) : ""}
                    {l.destination} | {fmtNum(l.pallets)} {msg("pallets |")}{" "}{l.products.length} {msg("produto(s) -")}{" "}
                    {fmtNum(l.products.reduce((s, p) => s + p.boxes, 0))} {msg("caixas")}</div>
                  {l.blockReason && (
                    <div role="alert" className="mt-2 flex items-start gap-1 text-xs font-semibold text-destructive">
                      <AlertTriangle className="mt-0.5 h-3 w-3 shrink-0" /> {l.blockReason}
                    </div>
                  )}
                  {l.warnings.length > 0 && (
                    <ul className="mt-1 space-y-0.5">
                      {l.warnings.map((w) => (
                        <li
                          key={w}
                          className="flex items-center gap-1 text-xs font-semibold text-warning-foreground"
                        >
                          <AlertTriangle className="h-3 w-3 text-warning" /> {w}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>
            <DialogFooter>
              <Button variant="outline" onClick={() => setReview(null)}>
                {msg("Voltar e editar")}</Button>
              <Button onClick={save} disabled={saving || !review.some((l) => !l.duplicate && !l.blockReason)}>
                {msg("Gravar")}{" "}{review.filter((l) => !l.duplicate && !l.blockReason).length} {msg("carga(s)")}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
