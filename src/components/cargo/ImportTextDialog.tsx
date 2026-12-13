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
import { buildImportEmail, checkBoxes, fmtNum, parseCargoText, formatPlateLine, mailtoHref, type ParsedLoad } from "@/lib/cargo";
import { fetchCatalog, importLoads } from "@/lib/cargo-api";
import { ImportProgress } from "@/components/cargo/ImportProgress";
import { fetchEmailGroups, fetchEmailMembers } from "@/lib/email-groups-api"
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";

export function ImportTextDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const [text, setText] = useState("");
  type Linha = ParsedLoad & { duplicate: boolean; linked: boolean; ehVinculo: boolean };
  const [review, setReview] = useState<Linha[] | null>(null);
  const [errors, setErrors] = useState<string[]>([]);
  const [saving, setSaving] = useState(false);
  /** Progresso da importação: {feito, total}. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const { data: groups = [] } = useQuery({ queryKey: ["email-groups"], queryFn: fetchEmailGroups });
  const { data: members = [] } = useQuery({ queryKey: ["email-group-members"], queryFn: fetchEmailMembers });

  const analyze = async () => {
    const { loads, errors } = parseCargoText(text);
    setErrors(errors);
    if (!loads.length) return setReview([]);
    const { data } = await supabase
      .from("cargo_loads")
      .select("load_date, load_number, dt")
      .in("load_number", loads.map((l) => l.load_number))
      .is("deleted_at", null);
    const catalog = await fetchCatalog().catch(() => []);
    loads.forEach((l) => l.warnings.push(...checkBoxes(l.products, catalog.map((c) => ({ ...c, boxes_per_pallet: Number(c.boxes_per_pallet) })))));
    const dtsDaRemessa = new Set(
      (data ?? []).filter((d) => (d as { dt?: string | null }).dt).map((d) => d.dt as string),
    );
    const existing = new Set(
      (data ?? [])
        .filter((d) => !dtsDaRemessa.has((d as { dt?: string | null }).dt ?? ""))
        .map((d) => `${d.load_date}|${d.load_number}`),
    );
    const agendaDts = new Set(
      (data ?? [])
        .filter((d) => (d as { dt?: string | null }).dt)
        .map((d) => d.dt as string),
    );
    setReview(
      loads.map((l) => {
        const duplicate = existing.has(`${l.load_date}|${l.load_number}`);
        const ehVinculo = !duplicate && !!l.dt && agendaDts.has(l.dt);
        return { ...l, duplicate, ehVinculo, linked: ehVinculo };
      }),
    );
  };

  const save = async () => {
    if (!review) return;
    setSaving(true);
    try {
      const pendentes = review.filter((l) => !l.duplicate);
      const result = await importLoads(pendentes, "texto", "remessa", {
        onProgress: (done, total) => setProgress({ done, total }),
      });
      const { inserted, linked, skipped, warnings } = result;
      toast.success(
        `${inserted} importada(s) ` +
        (linked ? ` | porém ${linked} vinculada(s) à agenda` : "") +
        (skipped.length ? ` e ${skipped.length} ignorada(s)` : ""),
      );
      warnings.slice(0, 5).forEach((w) => toast.warning(w, { duration: 8000 }));
      const fresh = pendentes;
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
          toast.warning("Nenhum email do faturamento encontrado, por favor contacte um administrador,");
        } else {
          window.location.href = mailtoHref(to, cc, mail.subject, mail.body);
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
            Importar cargas
          </DialogTitle>
        </DialogHeader>
        {progress ? (
          <ImportProgress done={progress.done} total={progress.total} />
        ) : !review ? (
          <>
            <p className="text-sm text-muted-foreground">Insira as linhas de cargas para importação</p>
            <Textarea
              rows={12}
              value={text}
              onChange={(e) => setText(e.target.value)}
              placeholder="Digite nesse campo..."
              className="font-mono text-xs"
            />
            <DialogFooter>
              <Button onClick={analyze} disabled={!text.trim()}>
                Analisar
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
            <div className="space-y-2">
              {review.map((l) => (
                <div
                  key={l.load_number}
                  className={`rounded-md border p-3 ${l.duplicate ? "opacity-60" : ""}`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="font-display text-lg font-bold">Carga {l.load_number}</span>
                      <span className="ml-2 text-xs text-muted-foreground">
                        {l.load_date.split("-").reverse().join("/")}
                      </span>
                    </div>
                    {l.duplicate && (
                      <span className="rounded bg-muted px-2 py-0.5 text-xs font-semibold">
                        Ignorada por já existir!
                      </span>
                    )}
                    {l.ehVinculo && (
                      <span className="rounded bg-blue-100 px-2 py-0.5 text-xs font-semibold text-blue-700">
                        Vinculada à agenda
                      </span>
                    )}
                    {!l.duplicate && !l.ehVinculo && (
                      <span className="rounded bg-emerald-100 px-2 py-0.5 text-xs font-semibold text-emerald-800">
                        Nova
                      </span>
                    )}
                  </div>
                  <div className="font-mono text-xs text-muted-foreground">
                    {formatPlateLine(l, "remessa")}
                    {l.dt ? ` | Transporte ${l.dt}` : ""}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {l.origin} → {l.destination_code ? `${l.destination_code} ` : ""}
                    {l.destination} | {fmtNum(l.pallets)} pallets | {l.products.length} produto(s) -{" "}
                    {fmtNum(l.products.reduce((s, p) => s + p.boxes, 0))} caixas
                  </div>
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
                Voltar e editar
              </Button>
              <Button onClick={save} disabled={saving || !review.some((l) => !l.duplicate)}>
                Gravar {review.filter((l) => !l.duplicate).length} carga(s)
              </Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
  );
}
