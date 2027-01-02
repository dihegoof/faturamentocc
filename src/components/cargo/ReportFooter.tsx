import { useState } from "react";
import { useLocation } from "@tanstack/react-router";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Textarea } from "@/components/ui/textarea";
import { MAX_REPORT, fetchMyReports, fmtDate, sendReport } from "@/lib/failure-reports";
import { msg } from "@/lib/messages";


export function StatusText({
  status,
  respondedAt,
}: {
  status: string;
  respondedAt?: string | null | undefined;
}) {
  if (status === "resolvida") {
    return <span className="text-xs font-semibold text-green-700">{msg("Validada")}</span>;
  }
  if (respondedAt) {
    return <span className="text-xs font-semibold text-amber-700">{msg("Respondida")}</span>;
  }
  return <span className="text-xs font-semibold text-red-700">{msg("Pendente")}</span>;
}

export function ReportFooter({ reporter }: { reporter: string }) {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const path = useLocation({ select: (l) => l.pathname });
  const qc = useQueryClient();
  const mine = useQuery({ queryKey: ["my-reports"], queryFn: fetchMyReports, enabled: open, refetchInterval: open ? 15000 : false, refetchOnMount: "always" });
  const send = useMutation({
    mutationFn: () => sendReport(text, path, reporter),
    onSuccess: () => {
      toast.success(msg("Relato enviado. Obrigado!"));
      setText("");
      void qc.invalidateQueries({ queryKey: ["my-reports"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <footer className="border-t px-4 py-4 text-center text-xs text-muted-foreground">
      {msg("Todos direitos reservados ao sistema, desenvolvido por DH |")}{" "}
      <a href="#relatar" onClick={(e) => { e.preventDefault(); setOpen(true); }} className="font-semibold text-primary underline-offset-2 hover:underline">
        {msg("Relate uma falha")}</a>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{msg("Relate uma falha")}</DialogTitle></DialogHeader>
          <div className="space-y-2">
            <Textarea value={text} maxLength={MAX_REPORT} rows={5} placeholder={msg("Descreva o que aconteceu…")} onChange={(e) => setText(e.target.value)} />
            <div className="flex items-center justify-between">
              <span className="text-xs text-muted-foreground">{text.length}/{MAX_REPORT}</span>
              <Button size="sm" disabled={!text.trim() || send.isPending} onClick={() => send.mutate()}>{msg("Enviar")}</Button>
            </div>
          </div>
          <div className="space-y-2 border-t pt-3">
            <h3 className="text-sm font-semibold">{msg("Meus relatos")}</h3>
            <div className="max-h-60 space-y-2 overflow-y-auto">
              {mine.data?.map((r) => (
                <div key={r.id} className="rounded border p-2 text-sm">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs text-muted-foreground">{fmtDate(r.created_at)} · {r.route}</span>
                    <StatusText status={r.status} respondedAt={r.responded_at} />
                  </div>
                  <p className="mt-1 line-clamp-3 whitespace-pre-wrap">{r.description}</p>
                </div>
              ))}
              {mine.data?.length === 0 && <p className="text-sm text-muted-foreground">{msg("Nenhum relato enviado.")}</p>}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </footer>
  );
}
