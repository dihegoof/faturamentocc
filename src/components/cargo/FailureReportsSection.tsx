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

function reportState(report: FailureReport) {
  if (report.status === "resolvida") return "validada";
  if (report.responded_at) return "respondida";
  return "pendente";
}

const cardClasses = {
  pendente: "border-red-300 bg-red-50 hover:bg-red-100",
  respondida: "border-amber-300 bg-amber-50 hover:bg-amber-100",
  validada: "border-green-300 bg-green-50 hover:bg-green-100",
} as const;

const stateOrder = { pendente: 0, respondida: 1, validada: 2 } as const;

export function FailureReportsSection() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [replying, setReplying] = useState(false);
  const [replyText, setReplyText] = useState("");
  const [deleting, setDeleting] = useState(false);

  const qc = useQueryClient();
  const all = useQuery({
    queryKey: ["all-reports"],
    queryFn: fetchAllReports,
    refetchInterval: open ? 15000 : false,
  });

  const selected = (all.data ?? []).find((report) => report.id === selectedId) ?? null;

  const closeDetail = () => {
    setSelectedId(null);
    setReplying(false);
    setReplyText("");
    setDeleting(false);
  };

  const resolve = useMutation({
    mutationFn: resolveReport,
    onSuccess: () => {
      toast.success(msg("Relato validado."));
      closeDetail();
      void qc.invalidateQueries({ queryKey: ["all-reports"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const remove = useMutation({
    mutationFn: deleteReport,
    onSuccess: () => {
      toast.success(msg("Relato excluído."));
      closeDetail();
      void qc.invalidateQueries({ queryKey: ["all-reports"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const reply = useMutation({
    mutationFn: (input: { id: string; message: string }) =>
      replyToFailureReport({ data: input }),
    onSuccess: () => {
      toast.success(msg("Resposta enviada para o e-mail do usuário."));
      setReplying(false);
      setReplyText("");
      void qc.invalidateQueries({ queryKey: ["all-reports"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const list = useMemo(() => {
    const term = q.trim().toLowerCase();
    return (all.data ?? [])
      .filter(
        (report) =>
          !term ||
          [report.reporter, report.route, report.description, report.status]
            .join(" ")
            .toLowerCase()
            .includes(term),
      )
      .slice()
      .sort(
        (a, b) =>
          stateOrder[reportState(a)] - stateOrder[reportState(b)] ||
          b.created_at.localeCompare(a.created_at),
      );
  }, [all.data, q]);

  const abertas = (all.data ?? []).filter((report) => report.status !== "resolvida").length;

  return (
    <div className="flex flex-wrap items-center gap-3">
      <Button variant="outline" onClick={() => setOpen(true)}>
        {msg("Ver relatos (")}
        {abertas} {msg("abertos)")}
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {msg("Relatos de falha")}{" "}
              {(all.data?.length ?? 0) > 0 && `(${all.data!.length})`}
            </DialogTitle>
          </DialogHeader>
          <Input
            placeholder={msg("Buscar por pessoa, tela, texto ou status")}
            value={q}
            onChange={(e) => setQ(e.target.value)}
            className="h-9"
          />
          {list.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {msg("Nenhum relato.")}
            </p>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {list.map((report) => (
                <button
                  key={report.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(report.id);
                    setReplying(false);
                    setReplyText("");
                    setDeleting(false);
                  }}
                  className={`rounded-xl border p-3 text-left text-sm transition-colors ${cardClasses[reportState(report)]}`}
                >
                  <div className="truncate font-semibold">{report.reporter}</div>
                  <div className="mt-1 text-xs text-muted-foreground">
                    {fmtDate(report.created_at)}
                  </div>
                  <div className="mt-1 truncate text-xs text-muted-foreground">
                    {report.route}
                  </div>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!selected} onOpenChange={(nextOpen) => !nextOpen && closeDetail()}>
        <DialogContent overlayClassName="z-[75]" className="z-[80] max-w-lg">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {selected?.reporter}
            </DialogTitle>
          </DialogHeader>

          {selected && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2 text-xs text-muted-foreground">
                <span>
                  {fmtDate(selected.created_at)} · {selected.route}
                </span>
                <StatusText status={selected.status} respondedAt={selected.responded_at} />
              </div>

              <div className="rounded-md border bg-muted/40 p-3 text-sm">
                <div className="mb-1 text-xs font-semibold text-muted-foreground">
                  {msg("Solicitação")}
                </div>
                <p className="whitespace-pre-wrap">{selected.description}</p>
              </div>

              {selected.admin_response && (
                <div className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm">
                  <div className="mb-1 text-xs font-semibold text-amber-800">
                    {msg("Resposta enviada")}
                    {selected.responded_at && ` · ${fmtDate(selected.responded_at)}`}
                  </div>
                  <p className="whitespace-pre-wrap">{selected.admin_response}</p>
                </div>
              )}

              {replying ? (
                <div className="space-y-3">
                  <Textarea
                    value={replyText}
                    maxLength={4000}
                    rows={6}
                    placeholder={msg("Digite a resposta para o usuário…")}
                    onChange={(e) => setReplyText(e.target.value)}
                  />
                  <div className="flex justify-end gap-2">
                    <Button
                      variant="outline"
                      onClick={() => {
                        setReplying(false);
                        setReplyText("");
                      }}
                    >
                      {msg("Cancelar")}
                    </Button>
                    <Button
                      disabled={!replyText.trim() || reply.isPending}
                      onClick={() =>
                        reply.mutate({ id: selected.id, message: replyText.trim() })
                      }
                    >
                      {msg("Enviar resposta")}
                    </Button>
                  </div>
                </div>
              ) : (
                <div className="grid grid-cols-3 gap-2 border-t pt-3">
                  <Button
                    size="sm"
                    variant="destructive"
                    disabled={remove.isPending}
                    onClick={() => setDeleting(true)}
                  >
                    {msg("Excluir")}
                  </Button>
                  <Button size="sm" variant="outline" onClick={() => setReplying(true)}>
                    {msg("Responder")}
                  </Button>
                  <Button
                    size="sm"
                    disabled={selected.status === "resolvida" || resolve.isPending}
                    onClick={() => resolve.mutate(selected.id)}
                  >
                    {msg("Validado")}
                  </Button>
                </div>
              )}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={deleting} onOpenChange={setDeleting}>
        <DialogContent overlayClassName="z-[85]" className="z-[90] max-w-sm">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {msg("Excluir relato")}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm">
            {msg(
              "Excluir este relato definitivamente? Ele some do banco e o usuário não é avisado.",
            )}
          </p>
          <div className="flex justify-end gap-2">
            <Button variant="outline" onClick={() => setDeleting(false)}>
              {msg("Cancelar")}
            </Button>
            <Button
              variant="destructive"
              disabled={!selected || remove.isPending}
              onClick={() => selected && remove.mutate(selected.id)}
            >
              {msg("Excluir")}
            </Button>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
