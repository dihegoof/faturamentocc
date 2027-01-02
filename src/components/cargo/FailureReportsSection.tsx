import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import {
  deleteReport,
  fetchAllReports,
  fmtDate,
  resolveReport,
  type FailureReport,
} from "@/lib/failure-reports";
import { replyToFailureReport } from "@/lib/failure-reports.functions";
import { StatusText } from "@/components/cargo/ReportFooter";
import { msg } from "@/lib/messages";


export function FailureReportsSection() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [replying, setReplying] = useState<FailureReport | null>(null);
  const [replyText, setReplyText] = useState("");
  const [deleting, setDeleting] = useState<FailureReport | null>(null);

  const qc = useQueryClient();
const all = useQuery({ queryKey: ["all-reports"], queryFn: fetchAllReports, refetchInterval: open ? 15000 : false });
const resolve = useMutation({
  mutationFn: resolveReport,
  onSuccess: () => { toast.success(msg("Relato validado.")); void qc.invalidateQueries({ queryKey: ["all-reports"] }); },
  onError: (e: Error) => toast.error(e.message),
});
const remove = useMutation({
  mutationFn: deleteReport,
  onSuccess: () => {
    toast.success(msg("Relato excluído."));
    setDeleting(null);
    void qc.invalidateQueries({ queryKey: ["all-reports"] });
  },
  onError: (e: Error) => toast.error(e.message),
});
const reply = useMutation({
  mutationFn: (input: { id: string; message: string }) =>
    replyToFailureReport({ data: input }),
  onSuccess: () => {
    toast.success(msg("Resposta enviada para o e-mail do usuário."));
    setReplying(null);
    setReplyText("");
  },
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
              {r.resolved_at && ` · ${msg("Validada")} ${fmtDate(r.resolved_at)}`}
            </div>
            <p className="flex-1 whitespace-pre-wrap border-t pt-2">{r.description}</p>
            <div className="grid grid-cols-3 gap-2 border-t pt-2">
              <Button
                size="sm"
                variant="destructive"
                disabled={remove.isPending}
                onClick={() => setDeleting(r)}
              >
                {msg("Excluir")}
              </Button>
              <Button
                size="sm"
                variant="outline"
                onClick={() => {
                  setReplying(r);
                  setReplyText("");
                }}
              >
                {msg("Responder")}
              </Button>
              <Button
                size="sm"
                disabled={r.status === "resolvida" || resolve.isPending}
                onClick={() => resolve.mutate(r.id)}
              >
                {msg("Validado")}
              </Button>
            </div>
          </div>
        ))}
      </div>
    )}
  </DialogContent>
</Dialog>

      <Dialog
        open={!!replying}
        onOpenChange={(nextOpen) => {
          if (!nextOpen) {
            setReplying(null);
            setReplyText("");
          }
        }}
      >
        <DialogContent overlayClassName="z-[75]" className="z-[80] max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{msg("Responder relato")}</DialogTitle>
          </DialogHeader>
          {replying && (
            <div className="space-y-3">
              <div className="rounded-md border bg-muted/40 p-3 text-sm">
                <div className="font-semibold">{replying.reporter}</div>
                <p className="mt-1 whitespace-pre-wrap">{replying.description}</p>
              </div>
              <Textarea
                value={replyText}
                maxLength={4000}
                rows={6}
                placeholder={msg("Digite a resposta para o usuário…")}
                onChange={(e) => setReplyText(e.target.value)}
              />
              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setReplying(null)}>
                  {msg("Cancelar")}
                </Button>
                <Button
                  disabled={!replyText.trim() || reply.isPending}
                  onClick={() =>
                    reply.mutate({ id: replying.id, message: replyText.trim() })
                  }
                >
                  {msg("Enviar resposta")}
                </Button>
              </div>
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!deleting} onOpenChange={(nextOpen) => !nextOpen && setDeleting(null)}>
        <DialogContent overlayClassName="z-[75]" className="z-[80] max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">{msg("Excluir relato")}</DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            {msg("Excluir este relato definitivamente? Ele some do banco e o usuário não é avisado.")}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(null)}>
              {msg("Cancelar")}
            </Button>
            <Button
              variant="destructive"
              disabled={!deleting || remove.isPending}
              onClick={() => deleting && remove.mutate(deleting.id)}
            >
              {msg("Excluir")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}