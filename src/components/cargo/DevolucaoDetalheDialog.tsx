import { useEffect, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { PackageCheck, Save, Truck } from "lucide-react";
import { toast } from "sonner";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Textarea } from "@/components/ui/textarea";
import { ExcluirDevolucaoButton } from "@/components/cargo/ExcluirDevolucaoButton";
import {
  atualizarDevolucao,
  dataSaidaDoSistema,
  formatarData,
  formatarDataHora,
  STATUS_DEVOLUCAO,
  usuarioAtualId,
  type DevolucaoCard,
  type PerfilDevolucao,
} from "@/lib/devolucoes-view";
import { msg } from "@/lib/messages";


type Props = {
  devolucao: DevolucaoCard | null;
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
  perfil: PerfilDevolucao;
};

export function DevolucaoDetalheDialog({ devolucao, open, onOpenChange, perfil }: Props) {
  const queryClient = useQueryClient();
  const [observacao, setObservacao] = useState("");
  const [conferido, setConferido] = useState(false);
  const [salvando, setSalvando] = useState(false);

  useEffect(() => {
    setConferido(false);
  }, [devolucao?.chave]);

  useEffect(() => {
    setObservacao(devolucao?.observacao ?? "");
  }, [devolucao?.chave, devolucao?.observacao]);

  if (!devolucao) return null;

  const status = STATUS_DEVOLUCAO[devolucao.status];
  const saidaSistema = dataSaidaDoSistema(devolucao.entradaConfirmadaEm);
  const observacaoLiberada = devolucao.status !== "aguardando_validacao";

  const gravar = async (
    montarValores: () => Promise<Record<string, unknown>>,
    mensagem: string,
  ) => {
    setSalvando(true);
    try {
      const valores = await montarValores();
      await atualizarDevolucao(devolucao.numeroNfd, valores);
      await queryClient.invalidateQueries({ queryKey: ["devolucoes"] });
      toast.success(mensagem);
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : msg("Não foi possível salvar."));
    } finally {
      setSalvando(false);
    }
  };

  const validarDescarga = () =>
    gravar(
      async () => ({
        status: "validada_pendente_entrada",
        remessa_confirmada_em: new Date().toISOString(),
        remessa_confirmada_por: await usuarioAtualId(),
      }),
      msg("Descarga validada. Devolução enviada ao Faturamento."),
    );

  const confirmarEntrada = () =>
    gravar(
      async () => ({
        status: "entrada_realizada",
        data_entrada: new Date().toISOString(),
        entrada_registrada_por: await usuarioAtualId(),
      }),
      msg("Entrada confirmada. Devolução finalizada."),
    );

  const salvarObservacao = () =>
    gravar(
      async () => ({ obs: observacao.trim() || null }),
      msg("Observação salva."),
    );

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex flex-wrap items-center gap-2 font-display text-2xl">
            {msg("ID#")}{devolucao.numeroNfd || msg("NFD")}
            <span className={`rounded px-2 py-0.5 text-xs font-semibold ${status.classe}`}>
              {status.rotulo}
            </span>
          </DialogTitle>
        </DialogHeader>

        <div className="grid gap-3 sm:grid-cols-2">
          <Info rotulo={msg("Chegou em")} valor={formatarData(devolucao.dataChegou)} />
          <Info rotulo={msg("NF referenciada")} valor={devolucao.nfReferenciada || "—"} />
          <Info rotulo={msg("Destino")} valor={devolucao.destino || "—"} className="sm:col-span-2" />
          <Info rotulo={msg("Motivo")} valor={devolucao.motivo || "—"} />
          <Info
            rotulo={msg("Descarga validada (Remessa)")}
            valor={formatarDataHora(devolucao.remessaValidadaEm)}
          />
          <Info
            rotulo={msg("Entrada confirmada (Faturamento)")}
            valor={formatarDataHora(devolucao.entradaConfirmadaEm)}
          />
          {saidaSistema && <Info rotulo={msg("Sai do sistema em")} valor={saidaSistema} />}
        </div>

        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">
            {msg("Produtos devolvidos")}</p>
          {devolucao.produtos.length === 0 ? (
            <p className="text-sm text-muted-foreground">{msg("Nenhum produto informado.")}</p>
          ) : (
            devolucao.produtos.map((produto, indice) => (
              <div
                key={`${produto.sku}-${indice}`}
                className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-3 py-2 text-sm"
              >
                <span className="font-mono font-semibold">
                  {produto.sku || msg("SKU não informado")}
                </span>
                <span className="text-muted-foreground">{msg("Qtd.:")}{" "}{produto.quantidade}</span>
              </div>
            ))
          )}
        </section>

        <section className="space-y-2">
          <p className="text-xs font-semibold uppercase text-muted-foreground">{msg("Observação")}</p>
          <Textarea
            rows={3}
            value={observacao}
            disabled={!observacaoLiberada || salvando}
            onChange={(evento) => setObservacao(evento.target.value)}
            placeholder={
              observacaoLiberada
                ? msg("Escreva uma observação para esta devolução")
                : msg("Liberada após validação da remessa")
            }
          />
          {observacaoLiberada && (
            <div className="flex justify-end">
              <Button
                type="button"
                size="sm"
                disabled={salvando || observacao.trim() === (devolucao.observacao ?? "")}
                onClick={() => void salvarObservacao()}
              >
                <Save className="mr-1 h-4 w-4" />
                {msg("Salvar observação")}</Button>
            </div>
          )}
        </section>

        <section className="space-y-3 rounded-lg border p-3">
          {devolucao.status === "aguardando_validacao" &&
            (perfil === "remessa" ? (
              <>
                <Button type="button" disabled={salvando} onClick={() => void validarDescarga()}>
                  <Truck className="mr-1 h-4 w-4" />
                  {msg("Validar descarga")}</Button>
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {msg("NFD Pendente de validação por parte da remessa")}</p>
            ))}

          {devolucao.status === "validada_pendente_entrada" &&
            (perfil === "faturamento" ? (
              <>
                <label className="flex items-start gap-2 text-sm">
                  <Checkbox
                    checked={conferido}
                    onCheckedChange={(valor) => setConferido(valor === true)}
                  />
                  <span> {msg("Conferi a NFD, os produtos e as quantidades.")}</span>
                </label>
                {conferido && (
                  <Button
                    type="button"
                    disabled={salvando}
                    onClick={() => void confirmarEntrada()}
                  >
                    <PackageCheck className="mr-1 h-4 w-4" />
                    {msg("Confirmar entrada")}</Button>
                )}
              </>
            ) : (
              <p className="text-sm text-muted-foreground">
                {msg("Descarga validada. Aguardando o Faturamento confirmar a entrada.")}</p>
            ))}

          {devolucao.status === "entrada_realizada" && (
            <p className="text-sm text-muted-foreground">
              {msg("Entrada confirmada em")}{" "}{formatarDataHora(devolucao.entradaConfirmadaEm)}.
              {saidaSistema ? msg(" Esta devolução sai do sistema em {saidaSistema}.", { "saidaSistema": saidaSistema }) : ""}
            </p>
          )}
        </section>

        <div className="flex justify-end">
          <ExcluirDevolucaoButton
            numeroNfd={devolucao.numeroNfd}
            onExcluida={() => onOpenChange(false)}
          />
        </div>
      </DialogContent>
    </Dialog>
  );
}

function Info({ rotulo, valor, className }: { rotulo: string; valor: string; className?: string }) {
  return (
    <div className={`rounded-md border bg-muted/30 px-3 py-2 ${className ?? ""}`}>
      <p className="text-xs uppercase text-muted-foreground">{rotulo}</p>
      <p className="text-sm font-medium">{valor}</p>
    </div>
  );
}