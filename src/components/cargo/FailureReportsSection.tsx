import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fetchAllReports, fmtDate, resolveReport } from "@/lib/failure-reports";
import { StatusText } from "@/components/cargo/ReportFooter";
import { cn } from "@/lib/utils";
import { msg } from "@/lib/messages";


export function FailureReportsSection() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [sel, setSel] = useState<string | null>(null);
  const qc = useQueryClient();
  const all = useQuery({ queryKey: ["all-reports"], queryFn: fetchAllReports, refetchInterval: open ? 15000 : false });
  const resolve = useMutation({
    mutationFn: resolveReport,
    onSuccess: () => { toast.success(msg("Marcado como resolvido.")); void qc.invalidateQueries({ queryKey: ["all-reports"] }); },
    onError: (e: Error) => toast.error(e.message),
  });
  const list = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (all.data ?? []).filter((r) => !t || [r.reporter, r.route, r.description, r.status].join(" ").toLowerCase().includes(t));
  }, [all.data, q]);
  const abertas = (all.data ?? []).filter((r) => r.status !== "resolvida").length;
  const cur = all.data?.find((r) => r.id === sel) ?? null;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => setOpen(true)}>{msg("Ver relatos (")}{abertas} {msg("abertos)")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-4xl">
          <DialogHeader><DialogTitle>{msg("Relatos de falha")}</DialogTitle></DialogHeader>
          <Input placeholder={msg("Buscar por pessoa, tela, texto ou status")} value={q} onChange={(e) => setQ(e.target.value)} />
          <div className="grid gap-3 md:grid-cols-2">
            <div className="max-h-[60vh] space-y-2 overflow-y-auto">
              {list.map((r) => (
                <button key={r.id} type="button" onClick={() => setSel(r.id)} className={cn("w-full rounded border p-2 text-left text-sm hover:bg-muted", sel === r.id && "border-primary")}>
                  <div className="flex justify-between gap-2"><span className="truncate font-semibold">{r.reporter}</span><StatusText status={r.status} /></div>
                  <div className="text-xs text-muted-foreground">{fmtDate(r.created_at)} · {r.route}</div>
                  <p className="line-clamp-2">{r.description}</p>
                </button>
              ))}
              {!list.length && <p className="text-sm text-muted-foreground">{msg("Nenhum relato.")}</p>}
            </div>
            <div className="rounded border p-3 text-sm">
              {cur ? (
                <div className="space-y-2">
                  <p><b>{msg("Enviado por:")}</b> {cur.reporter}</p>
                  <p><b>{msg("Quando:")}</b> {fmtDate(cur.created_at)}</p>
                  <p><b>{msg("Tela:")}</b> {cur.route}</p>
                  <p><b>{msg("Status:")}</b> <StatusText status={cur.status} />{cur.resolved_at && ` em ${fmtDate(cur.resolved_at)}`}</p>
                  <p className="whitespace-pre-wrap border-t pt-2">{cur.description}</p>
                  {cur.status !== "resolvida" && (
                    <Button size="sm" disabled={resolve.isPending} onClick={() => resolve.mutate(cur.id)}>{msg("Marcar como resolvido")}</Button>
                  )}
                </div>
              ) : <p className="text-muted-foreground">{msg("Selecione um relato.")}</p>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
