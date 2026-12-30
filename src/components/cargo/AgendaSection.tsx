import { useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { fetchAgendaImports, importAgenda } from "@/lib/cargo-api";
import { parseAgenda, type ParsedAgenda } from "@/lib/cargo";
import { readAgendaSheet } from "@/lib/xlsx-read";
import { msg } from "@/lib/messages";
import { CapaCanhotosDialog, dadosCapaDaAgenda } from "@/components/cargo/CapaCanhotosDialog";
import type { DadosCapaCanhotos } from "@/lib/capa-canhotos";


/**
 * Upload da agenda do Faturamento. A carga entra como "Aguardando Remessa":
 * fica bloqueada para todos até a Remessa confirmar placa e transportadora.
 */
export function AgendaSection({ uploadedBy }: { uploadedBy?: string | undefined }) {
  const qc = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  const [preview, setPreview] = useState<{ loads: ParsedAgenda[]; fileName: string } | null>(null);
  const [capa, setCapa] = useState<DadosCapaCanhotos | null>(null);

  const { data: imports = [] } = useQuery({
    queryKey: ["agenda-imports"],
    queryFn: () => fetchAgendaImports(20),
    enabled: open,
  });

  const send = useMutation({
    mutationFn: (p: { loads: ParsedAgenda[]; fileName: string }) =>
      importAgenda(p.loads, { fileName: p.fileName, uploadedBy }),
    onSuccess: (r, p) => {
      setCapa(dadosCapaDaAgenda(p.loads));
      toast.success(msg("{created} carga(s) criada(s) porém {matched} já existia(m)", { "created": r.created, "matched": r.matched }));
      if (r.warnings.length) toast.warning(msg("{length} aviso(s) na agenda", { "length": r.warnings.length }));
      setPreview(null);
      qc.invalidateQueries({ queryKey: ["agenda-imports"] });
      qc.invalidateQueries({ queryKey: ["loads"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  async function onFile(f: File) {
    try {
      const rows = await readAgendaSheet(await f.arrayBuffer());
      if (!rows.length) {
        toast.error(msg("O arquivo inserido não é válido"));
        return;
      }
      const { loads, errors } = parseAgenda(rows);
      if (errors.length) toast.error(errors[0]!);
      if (!loads.length) {
        toast.error(msg("Nenhuma carga reconhecida na agenda"));
        return;
      }
      setPreview({ loads, fileName: f.name });
    } catch (e) {
      toast.error(msg("Falha ao ler o arquivo: {message}", { "message": (e as Error).message }));
    }
  }

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
             
        <div className="flex gap-2">
          <Button size="sm" variant="outline" onClick={() => setOpen(true)}>{msg("Histórico de envios")}</Button>
          <Button size="sm" onClick={() => fileRef.current?.click()}>
            <Upload className="mr-1 size-4" /> {msg("Subir agenda")}</Button>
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
        </div>
      </div>

      {/* Revisão antes de gravar */}
      <Dialog open={!!preview} onOpenChange={(o) => { if (!o) setPreview(null); }}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{msg("Revisar agenda")}</DialogTitle>
          </DialogHeader>
          {preview && (
            <>
              <p className="text-sm text-muted-foreground">
                {preview.fileName} | {preview.loads.length} {msg("carga(s) -")}{" "}
                {preview.loads.reduce((n, l) => n + l.products.length, 0)} {msg("linha(s) de produto")}</p>
              <table className="w-full text-sm">
                <thead className="text-left text-muted-foreground">
                  <tr>
                    <th className="p-2">{msg("Data")}</th>
                    <th className="p-2">{msg("Carga")}</th>
                    <th className="p-2">{msg("Transporte")}</th>
                    <th className="p-2">{msg("Destino")}</th>
                    <th className="p-2">{msg("Pallets")}</th>
                    <th className="p-2">{msg("Produtos")}</th>
                    <th className="p-2">{msg("Avisos")}</th>
                  </tr>
                </thead>
                <tbody>
                  {preview.loads.map((l) => (
                    <tr key={l.load_number} className="border-t">
                      <td className="p-2">{l.load_date}</td>
                      <td className="p-2">{l.load_number}</td>
                      <td className="p-2 font-mono">
                        {l.dt || <span className="text-destructive">{msg("Ausente")}</span>}
                      </td>
                      <td className="p-2">{l.destination || "—"}</td>
                      <td className="p-2">{l.pallets}</td>
                      <td className="p-2">{l.products.length}</td>
                      <td className="p-2 text-xs text-muted-foreground">
                        {l.warnings.join("; ") || "—"}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="flex justify-end gap-2 pt-2">
                <Button variant="outline" onClick={() => setPreview(null)}>{msg("Cancelar")}</Button>
                <Button
                  disabled={send.isPending}
                  onClick={() => send.mutate({ loads: preview.loads, fileName: preview.fileName })}
                >
                  {send.isPending ? msg("Subindo…") : msg("Importar {length} carga(s)", { "length": preview.loads.length })}
                </Button>
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Log de envios */}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{msg("Envios da agenda")}</DialogTitle>
          </DialogHeader>
          {imports.length === 0 ? (
            <p className="py-4 text-center text-sm text-muted-foreground">{msg("Nenhum envio registrado.")}</p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-muted-foreground">
                <tr>
                  <th className="p-2">{msg("Quando")}</th>
                  <th className="p-2">{msg("Quem")}</th>
                  <th className="p-2">{msg("Arquivo")}</th>
                  <th className="p-2">{msg("Cargas")}</th>
                  <th className="p-2">{msg("Novas")}</th>
                  <th className="p-2">{msg("Já existiam")}</th>
                </tr>
              </thead>
              <tbody>
                {imports.map((a) => (
                  <tr key={a.id} className="border-t">
                    <td className="p-2">{new Date(a.uploaded_at).toLocaleString("pt-BR")}</td>
                    <td className="p-2">{a.uploaded_by ?? "—"}</td>
                    <td className="p-2">{a.file_name ?? "—"}</td>
                    <td className="p-2">{a.loads_total}</td>
                    <td className="p-2">{a.created_count}</td>
                    <td className="p-2">{a.matched_count}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </DialogContent>
      </Dialog>
          <CapaCanhotosDialog dados={capa} onClose={() => setCapa(null)} />
    </section>
  );
}
