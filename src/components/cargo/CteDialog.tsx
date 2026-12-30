import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Copy, Mail } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { RecipientField } from "@/components/cargo/RecipientField";
import { fetchEmailGroups, fetchEmailMembers } from "@/lib/email-groups-api";
import { cteInitialChips, resolveRecipients, type RecipientChip } from "@/lib/recipients";
import { useUpdateLoad } from "@/hooks/use-loads";
import { buildCteEmail, carrierMatches, formatPlateLine, type CargoLoad } from "@/lib/cargo";
import { msg } from "@/lib/messages";
import { currentUserMailtoHref } from "@/lib/cargo-email";


/** CT-e manual e-mail. Other "impressa" loads of the same carrier can be added to the same e-mail. */
export function CteDialog({
  loads,
  candidates = [],
  onClose,
}: {
  loads: CargoLoad[] | null;
  candidates?: CargoLoad[];
  onClose: () => void;
}) {
  const update = useUpdateLoad();
  const { data: groups } = useQuery({ queryKey: ["email-groups"], queryFn: fetchEmailGroups });
  const { data: members = [] } = useQuery({ queryKey: ["email-group-members"], queryFn: fetchEmailMembers });

  const [extra, setExtra] = useState<string[]>([]);
  const [to, setTo] = useState<RecipientChip[]>([]);
  const [cc, setCc] = useState<RecipientChip[]>([]);
  const [initKey, setInitKey] = useState("");

  const baseIds = (loads ?? []).map((l) => l.id).join(",");
  const carrier = loads?.[0]?.carrier;

  useEffect(() => setExtra([]), [baseIds]);

  // Preenche Para/Cc ao abrir o modal (uma vez por seleção, para não sobrescrever o que o usuário editou).
  useEffect(() => {
    if (!baseIds) {
      setInitKey("");
      return;
    }
    if (!groups) return;
    const key = `${baseIds}|${carrier ?? ""}`;
    if (key === initKey) return;
    const ini = cteInitialChips(groups, carrier);
    setTo(ini.to);
    setCc(ini.cc);
    setInitKey(key);
  }, [baseIds, carrier, groups, initKey]);

  const others = loads?.length
    ? candidates.filter((c) => !loads.some((l) => l.id === c.id) && carrierMatches(c.carrier, loads[0]!.carrier))
    : [];
  const list = [...(loads ?? []), ...others.filter((o) => extra.includes(o.id))];
  const email = list.length ? buildCteEmail(list) : { subject: "", body: "" };

  const toEmails = resolveRecipients(to, members);
  const ccEmails = resolveRecipients(cc, members);
  const semDestino = list.length > 0 && toEmails.length === 0;
  const openMail = async () => {
    try {
      window.location.href = await currentUserMailtoHref(toEmails, ccEmails, email.subject, email.body);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const markRequested = () => {
    const now = new Date().toISOString();
    Promise.all(
      list.map((l) => update(l, { cte_requested_at: now }, "CT-e manual solicitado", "faturamento", email.subject)),
    ).catch((e: Error) => toast.error(e.message));
    toast.success(msg("Solicitação registrada com sucesso"));
    onClose();
  };

  return (
    <Dialog open={!!loads?.length} onOpenChange={(o) => !o && onClose()}>
      <DialogContent overlayClassName="z-[75]" className="z-[80] max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{msg("Solicitar CT-e manual")}</DialogTitle>
        </DialogHeader>
        <div className="space-y-2 text-sm">
          <div>
            <div className="font-semibold">{msg("Para")}</div>
            <RecipientField value={to} onChange={setTo} members={members} placeholder={msg("Digite um e-mail ou grupo")} />
            {semDestino && (
              <p className="mt-1 text-xs font-semibold text-destructive">
                {msg("Nenhum e-mail para \"")}{list[0]?.carrier ?? "—"}{msg("\". Cadastre o grupo da transportadora no Painel.")}</p>
            )}
          </div>
          <div>
            <div className="font-semibold">{msg("Cc")}</div>
            <RecipientField value={cc} onChange={setCc} members={members} placeholder={msg("Digite um e-mail ou grupo")} />
          </div>
          {others.length > 0 && (
            <div className="rounded-md border p-2">
              <div className="mb-1 font-semibold">{msg("Juntar outras cargas da")}{" "}{list[0]?.carrier} {msg("no mesmo e-mail")}</div>
              <div className="space-y-1">
                {others.map((o) => (
                  <label key={o.id} className="flex items-center gap-2 text-xs">
                    <Checkbox
                      checked={extra.includes(o.id)}
                      onCheckedChange={(v) => setExtra((x) => (v ? [...x, o.id] : x.filter((id) => id !== o.id)))}
                    />
                    <span className="font-semibold">{formatPlateLine(o)}</span>
                    <span className="text-muted-foreground">{msg("Carga")}{" "}{o.load_number}</span>
                  </label>
                ))}
              </div>
            </div>
          )}
          <div className="font-semibold">{msg("Assunto")}</div>
          <Input readOnly value={email.subject} />
          <div className="font-semibold">{msg("Mensagem")}</div>
          <Textarea readOnly rows={11} value={email.body} className="font-mono text-xs" />
        </div>
        <DialogFooter className="flex-wrap gap-2">
          <Button
            variant="outline"
            onClick={() => {
              void navigator.clipboard.writeText(email.body);
              toast.success(msg("Mensagem copiada com sucesso"));
            }}
          >
            <Copy className="h-4 w-4" /> {msg("Copiar mensagem")}</Button>
          <Button variant="outline" onClick={openMail}>
            <Mail className="h-4 w-4" /> {msg("Abrir no Outlook")}
          </Button>
          <Button onClick={markRequested}>{msg("Confirmar que solicitei")}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
