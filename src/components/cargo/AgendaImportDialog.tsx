import { useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { FileSpreadsheet, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { importAgenda } from "@/lib/cargo-api";
import { parseAgenda, type ParsedAgenda } from "@/lib/cargo";
import { readAgendaSheet } from "@/lib/xlsx-read";
import { ImportProgress } from "@/components/cargo/ImportProgress";
import { CapaCanhotosDialog, dadosCapaDaAgenda } from "@/components/cargo/CapaCanhotosDialog";
import type { DadosCapaCanhotos } from "@/lib/import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { baixarCapaCanhotos, type DadosCapaCanhotos } from "@/lib/capa-canhotos";
import { msg } from "@/lib/messages";

/** Pergunta, logo após importar a agenda, se baixa a capa de canhotos do dia. */
export function CapaCanhotosDialog({
  dados,
  onClose,
}: {
  dados: DadosCapaCanhotos | null;
  onClose: () => void;
}) {
  const [baixando, setBaixando] = useState(false);

  async function baixar() {
    if (!dados) return;
    setBaixando(true);
    try {
      await baixarCapaCanhotos(dados);
      toast.success(msg("Capa de canhotos baixada."));
      onClose();
    } catch {
      toast.error(msg("Não foi possível gerar a capa de canhotos."));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <Dialog open={!!dados} onOpenChange={(aberto) => !aberto && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {msg("Capa de canhotos")}
          </DialogTitle>
        </DialogHeader>
        {dados && (
          <p className="text-sm text-muted-foreground">
            {msg("Agenda importada. Baixar a capa de canhotos de {data}, transportes {tpInicial} a {tpFinal}?", {
              data: dados.data,
              tpInicial: dados.tpInicial,
              tpFinal: dados.tpFinal,
            })}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={baixando}>
            {msg("Agora não")}
          </Button>
          <Button type="button" onClick={() => void baixar()} disabled={baixando}>
            <Download className="mr-1 h-4 w-4" />
            {baixando ? msg("Gerando…") : msg("Baixar capa")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Data da agenda + primeiro e último transporte, na ordem do arquivo. */
export function dadosCapaDaAgenda(
  loads: { load_date: string; dt: string }[],
): DadosCapaCanhotos | null {
  const comDt = loads.filter((l) => l.dt);
  if (!comDt.length) return null;
  const [ano, mes, dia] = comDt[0]!.load_date.split("-");
  return {
    data: ano && mes && dia ? `${dia}/${mes}/${ano}` : comDt[0]!.load_date,
    tpInicial: comDt[0]!.dt,
    tpFinal: comDt[comDt.length - 1]!.dt,
  };
}
capa-canhotos";
import { msg } from "@/lib/messages";


export function AgendaImportDialog({
  open,
  onOpenChange,
  uploadedBy,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  uploadedBy?: string;
}) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [fileName, setFileName] = useState("");
  const [loads, setLoads] = useState<ParsedAgenda[] | null>(null);
  /** Progresso da importação: {feito, total}. */
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [capa, setCapa] = useState<DadosCapaCanhotos | null>(null);

  const send = useMutation({
    mutationFn: (p: { loads: ParsedAgenda[]; fileName: string }) =>
      importAgenda(p.loads, {
  fileName: p.fileName,
  uploadedBy,
  onProgress: (done, total) => setProgress({ done, total }),
}),
    onSuccess: (r, p) => {
      setCapa(dadosCapaDaAgenda(p.loads));
      setProgress(null);
      toast.success(msg("{created} carga(s) criada(s) porém {matched} já existia(m)", { "created": r.created, "matched": r.matched }));
      if (r.warnings.length) toast.warning(msg("{length} aviso(s) na agenda", { "length": r.warnings.length }));
      qc.invalidateQueries({ queryKey: ["loads"] });
      qc.invalidateQueries({ queryKey: ["agenda-imports"] });
      close();
    },
    onError: (e: Error) => {
      setProgress(null);
      toast.error(e.message);
    },
  });

  function close() {
    onOpenChange(false);
    setFileName("");
    setLoads(null);
    setProgress(null);
  }

  async function onFile(f: File) {
    try {
      setFileName(f.name);
      const rows = await readAgendaSheet(await f.arrayBuffer());
      if (!rows.length) {
        toast.error(msg("O arquivo inserido é inválido"));
        return;
      }
      const parsed = parseAgenda(rows);
      if (parsed.errors.length) toast.error(parsed.errors[0]!);
      if (!parsed.loads.length) {
        toast.error(msg("Nenhuma carga reconhecida na agenda"));
        setLoads([]);
        return;
      }
      setLoads(parsed.loads);
    } catch (e) {
      toast.error(msg("Falha ao ler o arquivo: {message}", { "message": (e as Error).message }));
      setLoads(null);
    }
  }

  const comDt = loads?.filter((l) => l.dt) ?? [];
  const semDt = (loads?.length ?? 0) - comDt.length;

  return (
    <>
    <Dialog open={open} onOpenChange={(o) => (o ? onOpenChange(o) : close())}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{msg("Importar agenda")}</DialogTitle>
        </DialogHeader>

        {progress ? (
          <ImportProgress done={progress.done} total={progress.total} />
        ) : !loads ? (
          <>
            <p className="text-sm text-muted-foreground">
              {msg("Faça o upload da Agenda de programação para sincronização de cargas")}</p>
            <button
              type="button"
              onClick={() => fileRef.current?.click()}
              className="flex w-full flex-col items-center gap-2 rounded-xl border-2 border-dashed p-10 text-muted-foreground transition hover:border-primary hover:text-foreground"
            >
              <Upload className="h-8 w-8" />
              <span className="font-semibold">{msg("Clique para escolher o arquivo")}</span>
              <span className="text-xs">{msg("somente arquivo de programações serão aceitos!")}</span>
            </button>
            <input
              ref={fileRef}
              type="file"
              accept=".xlsx,.xls"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void onFile(f);
                e.target.value = "";
              }}
            />
          </>
        ) : (
          <>
            <div className="flex items-center gap-2 text-sm">
              <FileSpreadsheet className="h-4 w-4" />
              <strong>{fileName}</strong>
              <span className="text-muted-foreground">
                | {loads.length} {msg("carga(s) |")}{" "}{comDt.length} {msg("com transporte")}</span>
            </div>

            {semDt > 0 && (
              <div className="rounded-md border border-amber-400/60 bg-amber-50 p-3 text-sm text-amber-900">
                <strong>{semDt} {msg("carga(s) sem transporte")}</strong>{msg(", essas não serão carregadas no banco de dados")}</div>
            )}

            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="p-2">{msg("Data")}</th>
                  <th className="p-2">{msg("Carga")}</th>
                  <th className="p-2">{msg("Transporte")}</th>
                  <th className="p-2">{msg("Destino")}</th>
                  <th className="p-2">{msg("Pallets")}</th>
                </tr>
              </thead>
              <tbody>
                {loads.map((l) => (
                  <tr key={l.load_number} className="border-t">
                    <td className="p-2">{l.load_date.split("-").reverse().join("/")}</td>
                    <td className="p-2">{l.load_number}</td>
                    <td className="p-2 font-mono">
                      {l.dt || <span className="text-destructive">{msg("Ausente")}</span>}
                    </td>
                    <td className="p-2">{l.destination || "—"}</td>
                    <td className="p-2">{l.pallets}</td>
                  </tr>
                ))}
              </tbody>
            </table>

            <DialogFooter>
              <Button variant="outline" onClick={close}>{msg("Cancelar")}</Button>
              <Button
                disabled={send.isPending || !comDt.length}
                onClick={() => send.mutate({ loads: comDt, fileName })}
              >
                {msg("Importar")}{" "}{comDt.length} {msg("carga(s)")}</Button>
            </DialogFooter>
          </>
        )}
      </DialogContent>
    </Dialog>
    <CapaCanhotosDialog dados={capa} onClose={() => setCapa(null)} />
    </>
  );
}
