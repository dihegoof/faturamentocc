import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PackageOpen, Plus } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DevolucaoDetalheDialog } from "@/components/cargo/DevolucaoDetalheDialog";
import {
  agruparDevolucoes,
  correspondeBusca,
  db,
  formatarData,
  STATUS_DEVOLUCAO,
  type DevolucaoCard,
  type DevolucaoLinha,
  type PerfilDevolucao,
} from "@/lib/devolucoes-view";
import { msg } from "@/lib/messages";

export { agruparDevolucoes };

const COR_CARD: Record<DevolucaoCard["status"], string> = {
  aguardando_validacao: "border-zinc-300 bg-zinc-100",
  validada_pendente_entrada: "border-red-200 bg-red-50",
  entrada_realizada: "border-emerald-200 bg-emerald-50",
};

export function DevolucoesListaModal({
  open,
  onOpenChange,
  onAddDevolucao,
  perfil,
}: {
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
  onAddDevolucao: () => void;
  perfil: PerfilDevolucao;
}) {
  const [busca, setBusca] = useState("");
  const [selecionada, setSelecionada] = useState<DevolucaoCard | null>(null);

  const {
    data: linhas = [],
    isLoading,
    isError,
    error,
  } = useQuery({
    queryKey: ["devolucoes"],
    enabled: open,
    queryFn: async () => {
      const { data, error: erroBanco } = await db
        .from("devolucoes")
        .select("*")
        .order("data_chegou", { ascending: false });
      if (erroBanco) throw new Error(erroBanco.message);
      return Array.isArray(data) ? (data as DevolucaoLinha[]) : [];
    },
  });

  const devolucoes = useMemo(() => agruparDevolucoes(linhas), [linhas]);
  const filtradas = useMemo(
    () => devolucoes.filter((item) => correspondeBusca(item, busca)),
    [devolucoes, busca],
  );
  // Mantém o detalhe aberto com os dados frescos depois de confirmar.
  const detalhe = selecionada
    ? (devolucoes.find((d) => d.chave === selecionada.chave) ?? selecionada)
    : null;

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(aberto) => {
          onOpenChange(aberto);
          if (!aberto) setBusca("");
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {msg("Devoluções")} {devolucoes.length > 0 && `(${devolucoes.length})`}
            </DialogTitle>
          </DialogHeader>

          <div className="flex flex-wrap items-center gap-2">
            <Input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder={msg("Buscar por NFD, NF referenciada, SKU, destino, motivo ou observação")}
              className="h-9 min-w-0 flex-1"
            />
            <Button
              type="button"
              onClick={() => {
                onOpenChange(false);
                onAddDevolucao();
              }}
            >
              <Plus className="mr-1 h-4 w-4" />
              {msg("Add devolução")}
            </Button>
          </div>

          {busca.trim() && !isLoading && !isError && (
            <p className="text-xs text-muted-foreground">
              {filtradas.length} {msg("de")} {devolucoes.length} {msg("devolução(ões)")}
            </p>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">
              {msg("Carregando devoluções…")}
            </p>
          ) : isError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              {msg("Não foi possível carregar as devoluções:")}{" "}
              {error instanceof Error ? error.message : msg("erro desconhecido")}.
            </p>
          ) : filtradas.length === 0 ? (
            <div className="py-8 text-center">
              <PackageOpen className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {busca.trim()
                  ? msg("Nenhuma devolução encontrada para essa busca.")
                  : msg("Nenhuma devolução cadastrada.")}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtradas.map((devolucao) => (
                <button
                  key={devolucao.chave}
                  type="button"
                  onClick={() => setSelecionada(devolucao)}
                  className={`min-w-0 space-y-3 rounded-lg border p-3 text-left transition hover:shadow-md ${COR_CARD[devolucao.status]}`}
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-black/10 pb-2">
                    <div>
                      <h3 className="font-display text-lg font-bold">
                        {msg("ID#")}
                        {devolucao.numeroNfd || msg("NFD")}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {msg("Chegou:")} {formatarData(devolucao.dataChegou)}
                      </p>
                    </div>
                    <span
                      className={`rounded px-2 py-0.5 text-xs font-semibold ${STATUS_DEVOLUCAO[devolucao.status].classe}`}
                    >
                      {STATUS_DEVOLUCAO[devolucao.status].rotulo}
                    </span>
                  </div>

                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="text-muted-foreground">{msg("Destino:")} </span>
                      <strong>{devolucao.destino || "—"}</strong>
                    </p>
                    {devolucao.nfReferenciada && (
                      <p>
                        <span className="text-muted-foreground">{msg("NF referenciada:")} </span>
                        <strong>{devolucao.nfReferenciada}</strong>
                      </p>
                    )}
                  </div>

                  <div className="space-y-1.5">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">
                      {msg("Produtos devolvidos")}
                    </p>
                    {devolucao.produtos.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {msg("Nenhum produto informado.")}
                      </p>
                    ) : (
                      devolucao.produtos.map((produto, indice) => (
                        <div
                          key={`${produto.sku}-${indice}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-black/10 bg-white/60 px-2 py-1.5 text-sm"
                        >
                          <span className="font-mono font-semibold">
                            {produto.sku || msg("SKU não informado")}
                          </span>
                          <span className="text-muted-foreground">
                            {msg("Qtd.:")} {produto.quantidade}
                          </span>
                        </div>
                      ))
                    )}
                  </div>
                </button>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <DevolucaoDetalheDialog
        devolucao={detalhe}
        open={!!detalhe}
        onOpenChange={(aberto) => {
          if (!aberto) setSelecionada(null);
        }}
        perfil={perfil}
      />
    </>
  );
}
