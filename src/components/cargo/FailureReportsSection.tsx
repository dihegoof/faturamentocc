import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { fetchAllReports, fmtDate, resolveReport } from "@/lib/failure-reports";
import { StatusText } from "@/components/cargo/ReportFooter";
import { msg } from "@/lib/messages";


export function FailureReportsSection() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");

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
  
  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => setOpen(true)}>{msg("Ver relatos (")}{abertas} {msg("abertos)")}</Button>
      <Dialog open={open} onOpenChange={setOpen}>
  <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
    <DialogHeader>
      <DialogTitle className="font-display text-2xl">
        {msg("Relatos de falha")}{" "}{(all.data?.length ?? 0) > 0 && `(${all.data!.length})`}
      </DialogTitle>
    </DialogHeader>
    <Input placeholder={msg("Buscar por pessoa, tela, texto ou status")} value={q} onChange={(e) => setQ(e.target.value)} className="h-9" />
    {list.length === 0 ? (
      <p className="py-6 text-center text-sm text-muted-foreground">{msg("Nenhum relato.")}</p>
    ) : (
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {list.map((r) => (
          <div key={r.id} className="flex flex-col gap-2 rounded-xl border bg-card p-3 text-sm">
            <div className="flex items-start justify-between gap-2">
              <span className="truncate font-semibold">{r.reporter}</span>
              <StatusText status={r.status} />
            </div>
            <div className="text-xs text-muted-foreground">
              {fmtDate(r.created_at)} · {r.route}
              {r.resolved_at && ` · ${msg("Resolvida")} ${fmtDate(r.resolved_at)}`}
            </div>
            <p className="flex-1 whitespace-pre-wrap border-t pt-2">{r.description}</p>
            {r.status !== "resolvida" && (
              <div className="flex justify-end">
                <Button size="sm" disabled={resolve.isPending} onClick={() => resolve.mutate(r.id)}>
                  {msg("Marcar como resolvido")}</Button>
              </div>
            )}
          </div>
        ))}
      </div>
    )}
  </DialogContent>
</Dialog>
    </div>
  );
}
