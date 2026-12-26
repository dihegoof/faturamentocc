import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  archivePeriod,
  fetchArchiveExports,
  fetchArchivePeriodData,
  fetchPendingArchive,
  fetchSettings,
  markArchiveDownloaded,
  purgeArchived,
  setSetting,
} from "@/lib/cargo-api";
import { buildXlsx, downloadBlob } from "@/lib/archive-excel";
import { msg } from "@/lib/messages";

/**
 * Retenção e arquivo morto.
 * - Automático: a cada X meses (configurável) prepara o arquivo do que já
 *   passou da retenção e avisa o admin aqui no painel.
 * - Manual: o admin escolhe "cargas com mais de X meses" e gera na hora.
 * - O Excel fica pronto para baixar; o expurgo (apagar do banco) só libera
 *   depois do download E da carência (purge_allowed_at). Nada some antes.
 */

const AUTO_MONTHS_KEY = "archive_auto_months";
const LAST_AUTO_KEY = "archive_last_auto_at";

const iso = (d: Date) => d.toISOString().slice(0, 10);
const monthsAgo = (n: number) => {
  const d = new Date();
  d.setMonth(d.getMonth() - n);
  return iso(d);
};

type Row = Record<string, unknown>;
const cell = (v: unknown): string | number =>
  v === null || v === undefined ? "" : typeof v === "number" ? v : String(v);

function toSheet(name: string, rows: Row[]) {
  const cols = [...new Set(rows.flatMap((r) => Object.keys(r)))];
  return { name, rows: [cols, ...rows.map((r) => cols.map((c) => cell(r[c])))] };
}

export function ArchiveSection() {
  const qc = useQueryClient();
  const [manualMonths, setManualMonths] = useState(6);
  const [autoMonthsInput, setAutoMonthsInput] = useState("");
  const autoChecked = useRef(false);

  const { data: pending = [] } = useQuery({ queryKey: ["pending-archive"], queryFn: fetchPendingArchive });
  const { data: exports = [] } = useQuery({ queryKey: ["archive-exports"], queryFn: fetchArchiveExports });
  const { data: settings = [] } = useQuery({ queryKey: ["app-settings"], queryFn: fetchSettings });
  const setting = (k: string) => settings.find((s) => s.key === k)?.value ?? "";
  const autoMonths = Number(setting(AUTO_MONTHS_KEY) || 0);

  const invalidate = () => {
    qc.invalidateQueries({ queryKey: ["archive-exports"] });
    qc.invalidateQueries({ queryKey: ["pending-archive"] });
    qc.invalidateQueries({ queryKey: ["app-settings"] });
  };

  const archive = useMutation({
    mutationFn: ({ start, end }: { start: string; end: string }) => archivePeriod(start, end),
    onSuccess: () => {
      toast.success(msg("Arquivo morto gerado. Baixe o Excel na lista abaixo."));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const purge = useMutation({
    mutationFn: (id: string) => purgeArchived(id),
    onSuccess: (n) => {
      toast.success(msg("{n} carga(s) apagada(s) do banco após o arquivamento", { n }));
      invalidate();
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const [downloading, setDownloading] = useState<string | null>(null);
  async function download(a: (typeof exports)[number]) {
    setDownloading(a.id);
    try {
      const { loads, products, history } = await fetchArchivePeriodData(a.period_start, a.period_end);
      const blob = buildXlsx([
        toSheet("Cargas", loads),
        toSheet("Produtos", products),
        toSheet("Historico", history),
      ]);
      downloadBlob(blob, `arquivo-morto-${a.period_start}-a-${a.period_end}.xlsx`);
      await markArchiveDownloaded(a.id);
      toast.success(msg("Excel baixado. O expurgo libera após a carência."));
      invalidate();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setDownloading(null);
    }
  }

  // Automático: ao abrir o painel, se venceu o prazo configurado e há
  // período pendente, prepara o arquivo e avisa. (Rodar com o app fechado
  // depende de agendador no banco, via Lovable.)
  useEffect(() => {
    if (autoChecked.current || !autoMonths || !pending.length) return;
    const last = setting(LAST_AUTO_KEY);
    const due = !last || new Date(last).getTime() < new Date(monthsAgo(autoMonths)).getTime();
    if (!due) return;
    autoChecked.current = true;
    const first = pending[0]!.first_date ?? "";
    const lastDate = pending[pending.length - 1]!.last_date ?? "";
    archivePeriod(first, lastDate)
      .then(async () => {
        await setSetting(LAST_AUTO_KEY, new Date().toISOString());
        toast.success(msg("Arquivo automático pronto para baixar no painel."));
        invalidate();
      })
      .catch((e: Error) => toast.error(e.message));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoMonths, pending.length]);

  const readyToDownload = exports.filter((a) => a.status === "exportado" && !a.downloaded_at);

  return (
    <section className="rounded-xl border bg-card p-3">
      <div className="space-y-4">
        <div>
          <h2 className="font-semibold">{msg("Retenção e arquivo morto")}</h2>
          <p className="text-sm text-muted-foreground">
            {msg("Disponíveis para exportação:")} {pending.length}
            {pending.map((p) => (
              <span key={p.first_date} className="block">
                {p.first_date} → {p.last_date} | {p.loads_count} {msg("carga(s)")}
              </span>
            ))}
          </p>
          {readyToDownload.length > 0 && (
            <p className="mt-1 text-sm font-medium text-emerald-600">
              {msg("{n} arquivo(s) pronto(s) para baixar.", { n: readyToDownload.length })}
            </p>
          )}
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="rounded-md border p-3">
            <h3 className="text-sm font-semibold">{msg("Automático")}</h3>
            <p className="text-xs text-muted-foreground">
              {autoMonths
                ? msg("Preparando um arquivo a cada {n} mês(es).", { n: autoMonths })
                : msg("Desligado. Defina de quantos em quantos meses ele prepara o arquivo.")}
            </p>
            <div className="mt-2 flex items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="archive-auto" className="text-xs">{msg("A cada (meses)")}</Label>
                <Input
                  id="archive-auto"
                  type="number"
                  min={0}
                  className="h-9 w-24"
                  placeholder={String(autoMonths || 3)}
                  value={autoMonthsInput}
                  onChange={(e) => setAutoMonthsInput(e.target.value)}
                />
              </div>
              <Button
                size="sm"
                onClick={async () => {
                  await setSetting(AUTO_MONTHS_KEY, String(Math.max(0, Number(autoMonthsInput || 0))));
                  toast.success(msg("Configuração salva."));
                  invalidate();
                }}
              >
                {msg("Salvar")}
              </Button>
            </div>
          </div>

          <div className="rounded-md border p-3">
            <h3 className="text-sm font-semibold">{msg("Manual")}</h3>
            <p className="text-xs text-muted-foreground">
              {msg("Gera o arquivo das cargas com mais de X meses, agora.")}
            </p>
            <div className="mt-2 flex items-end gap-2">
              <div className="space-y-1">
                <Label htmlFor="archive-manual" className="text-xs">{msg("Mais de (meses)")}</Label>
                <Input
                  id="archive-manual"
                  type="number"
                  min={1}
                  className="h-9 w-24"
                  value={manualMonths}
                  onChange={(e) => setManualMonths(Math.max(1, Number(e.target.value || 1)))}
                />
              </div>
              <Button
                size="sm"
                disabled={archive.isPending}
                onClick={() => archive.mutate({ start: "2000-01-01", end: monthsAgo(manualMonths) })}
              >
                {msg("Gerar arquivo")}
              </Button>
            </div>
          </div>
        </div>

        <div>
          <h3 className="font-semibold">{msg("Arquivos gerados")} ({exports.length})</h3>
          {exports.length === 0 ? (
            <p className="text-sm text-muted-foreground">{msg("Nenhum arquivo gerado ainda.")}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="p-2">{msg("Período")}</th>
                  <th className="p-2">{msg("Cargas")}</th>
                  <th className="p-2">{msg("Status")}</th>
                  <th className="p-2">{msg("Libera expurgo em")}</th>
                  <th className="p-2" />
                </tr>
              </thead>
              <tbody>
                {exports.map((a) => {
                  const downloaded = !!a.downloaded_at;
                  const graceOver = !!a.purge_allowed_at && new Date(a.purge_allowed_at) <= new Date();
                  return (
                    <tr key={a.id} className="border-t">
                      <td className="p-2">{a.period_start} → {a.period_end}</td>
                      <td className="p-2">{a.loads_count}</td>
                      <td className="p-2">
                        {a.status}
                        {a.status === "exportado" && (downloaded ? ` · ${msg("baixado")}` : ` · ${msg("aguardando download")}`)}
                      </td>
                      <td className="p-2">
                        {a.purge_allowed_at ? new Date(a.purge_allowed_at).toLocaleDateString("pt-BR") : "—"}
                      </td>
                      <td className="p-2">
                        <div className="flex justify-end gap-1">
                          <Button
                            size="sm"
                            variant="outline"
                            disabled={a.status !== "exportado" || downloading === a.id}
                            onClick={() => download(a)}
                          >
                            {downloading === a.id ? msg("Gerando…") : msg("Baixar Excel")}
                          </Button>
                          <Button
                            size="sm"
                            variant="ghost"
                            disabled={a.status !== "exportado" || !downloaded || !graceOver || purge.isPending}
                            title={
                              !downloaded
                                ? msg("Baixe o Excel antes de expurgar.")
                                : !graceOver
                                  ? msg("Aguardando o fim da carência.")
                                  : undefined
                            }
                            onClick={() => {
                              if (confirm(msg("Apagar do banco as cargas deste arquivo? O Excel baixado é a cópia que fica.")))
                                purge.mutate(a.id);
                            }}
                          >
                            {msg("Expurgar")}
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </section>
  );
}
