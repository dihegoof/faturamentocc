import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { PackageOpen, Upload } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { DevolucaoDetalheDialog } from "@/components/cargo/DevolucaoDetalheDialog";
import {
  agruparDevolucoes,
  correspondeBusca,
  db,
  formatarData,
  STATUS_DEVOLUCAO,
  type DevolucaoLinha,
  type PerfilDevolucao,
} from "@/lib/devolucoes-view";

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
  const [selecionadaChave, setSelecionadaChave] = useState<string | null>(null);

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

  const selecionada = devolucoes.find((item) => item.chave === selecionadaChave) ?? null;

  const fecharLista = (aberto: boolean) => {
    onOpenChange(aberto);
    if (!aberto) {
      setBusca("");
      setSelecionadaChave(null);
    }
  };

  return (
    <>
      <Dialog open={open} onOpenChange={fecharLista}>
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Devoluções {devolucoes.length > 0 && `(${devolucoes.length})`}
            </DialogTitle>
          </DialogHeader>

          <div className="flex items-center gap-2">
            <Input
              value={busca}
              onChange={(evento) => setBusca(evento.target.value)}
              placeholder="Buscar por NFD, NF referenciada, SKU, destino, motivo, status ou observação"
              className="h-9 min-w-0 flex-1"
            />
            <Button
              type="button"
              size="icon"
              variant="outline"
              title="Enviar PDF da NFD"
              aria-label="Enviar PDF da NFD"
              onClick={() => {
                onOpenChange(false);
                onAddDevolucao();
              }}
            >
              <Upload className="h-4 w-4" />
            </Button>
          </div>

          {busca.trim() && !isLoading && !isError && (
            <p className="text-xs text-muted-foreground">
              {filtradas.length} de {devolucoes.length} devolução(ões)
            </p>
          )}

          {isLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">Carregando devoluções…</p>
          ) : isError ? (
            <p className="rounded-md border border-destructive/40 bg-destructive/5 p-3 text-sm text-destructive">
              Não foi possível carregar as devoluções:{" "}
              {error instanceof Error ? error.message : "erro desconhecido"}.
            </p>
          ) : filtradas.length === 0 ? (
            <div className="py-8 text-center">
              <PackageOpen className="mx-auto mb-2 h-8 w-8 text-muted-foreground" />
              <p className="text-sm text-muted-foreground">
                {busca.trim()
                  ? "Nenhuma devolução encontrada para essa busca."
                  : "Nenhuma devolução cadastrada."}
              </p>
            </div>
          ) : (
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
              {filtradas.map((devolucao) => {
                const status = STATUS_DEVOLUCAO[devolucao.status];
                const resumoProdutos = devolucao.produtos
                  .map((produto) => `${produto.sku || "SKU?"} · Qtd. ${produto.quantidade}`)
                  .join(" | ");

                return (
                  <button
                    key={devolucao.chave}
                    type="button"
                    onClick={() => setSelecionadaChave(devolucao.chave)}
                    className="min-w-0 space-y-3 rounded-lg border bg-card p-3 text-left transition hover:border-primary/60 hover:shadow-sm"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                      <div>
                        <h3 className="font-display text-lg font-bold">
                          ID#{devolucao.numeroNfd || "NFD"}
                        </h3>
                        <p className="text-xs text-muted-foreground">
                          Chegou: {formatarData(devolucao.dataChegou)}
                        </p>
                      </div>
                      <div className="flex flex-wrap justify-end gap-1">
                        {devolucao.nfReferenciada && (
                          <span className="rounded bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800">
                            NF ref. {devolucao.nfReferenciada}
                          </span>
                        )}
                        <span className={`rounded px-2 py-1 text-xs font-semibold ${status.classe}`}>
                          {status.rotulo}
                        </span>
                      </div>
                    </div>

                    <p className="text-sm">
                      <span className="text-muted-foreground">Destino: </span>
                      <strong>{devolucao.destino || "—"}</strong>
                    </p>

                    <p className="truncate text-sm text-muted-foreground">
                      {resumoProdutos || "Nenhum produto informado."}
                    </p>

                    <p className="text-xs text-muted-foreground">Clique para ver detalhes</p>
                  </button>
                );
              })}
            </div>
          )}
        </DialogContent>
      </Dialog>

      <DevolucaoDetalheDialog
        devolucao={selecionada}
        open={open && !!selecionada}
        onOpenChange={(aberto) => {
          if (!aberto) setSelecionadaChave(null);
        }}
        perfil={perfil}
      />
    </>
  );
}