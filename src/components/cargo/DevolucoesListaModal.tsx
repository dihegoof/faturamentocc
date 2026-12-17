import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { PackageOpen, Pencil, Plus, Save, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { supabase } from "@/integrations/supabase/client";
import { ExcluirDevolucaoButton } from "@/components/cargo/ExcluirDevolucaoButton";
import { msg } from "@/lib/messages";


type DevolucaoLinha = {
  id?: string;
  numero_nfd?: string | number | null;
  numero_nf_referenciada?: string | number | null;
  destino?: string | null;
  sku?: string | null;
  qtd_devolvida?: number | string | null;
  data_chegou?: string | null;
  motivo_devolucao?: string | null;
  obs?: string | null;
  created_at?: string | null;
  deleted_at?: string | null;
};

type DbError = { message: string } | null;

type DevolucoesDb = {
  from: (table: "devolucoes") => {
    select: (columns: "*") => {
      order: (
        column: "data_chegou",
        options: { ascending: false },
      ) => PromiseLike<{ data: unknown; error: DbError }>;
    };
    update: (values: { obs: string | null }) => {
      eq: (
        column: "numero_nfd",
        value: string,
      ) => PromiseLike<{ error: DbError }>;
    };
  };
};

type ProdutoDevolvido = {
  sku: string;
  quantidade: string;
};

type DevolucaoCard = {
  chave: string;
  numeroNfd: string;
  nfReferenciada: string;
  destino: string;
  dataChegou: string;
  motivo: string;
  observacao: string;
  produtos: ProdutoDevolvido[];
};

const db = supabase as unknown as DevolucoesDb;

function normalizar(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]/g, "");
}

function formatarData(valor: string): string {
  if (!valor) return "—";
  const [ano, mes, dia] = valor.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : valor;
}

function formatarQuantidade(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero)
    ? numero.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
    : String(valor);
}

export function agruparDevolucoes(linhas: DevolucaoLinha[]): DevolucaoCard[] {
  const grupos = new Map<string, DevolucaoCard>();

  linhas.filter((linha) => !linha.deleted_at).forEach((linha, indice) => {
    const numeroNfd = String(linha.numero_nfd ?? "").trim();
    const chave = numeroNfd || String(linha.id ?? `sem-nfd-${indice}`);

    let grupo = grupos.get(chave);
    if (!grupo) {
      grupo = {
        chave,
        numeroNfd,
        nfReferenciada: String(linha.numero_nf_referenciada ?? "").trim(),
        destino: String(linha.destino ?? "").trim(),
        dataChegou: String(linha.data_chegou ?? "").trim(),
        motivo: String(linha.motivo_devolucao ?? "").trim(),
        observacao: String(linha.obs ?? "").trim(),
        produtos: [],
      };
      grupos.set(chave, grupo);
    }

    const sku = String(linha.sku ?? "").trim();
    if (sku || linha.qtd_devolvida !== null && linha.qtd_devolvida !== undefined) {
      grupo.produtos.push({
        sku,
        quantidade: formatarQuantidade(linha.qtd_devolvida),
      });
    }

    if (!grupo.observacao && linha.obs) {
      grupo.observacao = linha.obs;
    }
  });

  return [...grupos.values()].sort((a, b) =>
    b.dataChegou.localeCompare(a.dataChegou),
  );
}

function correspondeBusca(devolucao: DevolucaoCard, busca: string): boolean {
  const termo = normalizar(busca);
  if (!termo) return true;

  const campos = [
    devolucao.numeroNfd,
    devolucao.nfReferenciada,
    devolucao.destino,
    devolucao.dataChegou,
    devolucao.motivo,
    devolucao.observacao,
    ...devolucao.produtos.flatMap((produto) => [
      produto.sku,
      produto.quantidade,
    ]),
  ];

  return campos.some((campo) => normalizar(campo).includes(termo));
}

export function DevolucoesListaModal({
  open,
  onOpenChange,
  onAddDevolucao,
}: {
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
  onAddDevolucao: () => void;
}) {
  const queryClient = useQueryClient();
  const [busca, setBusca] = useState("");
  const [editando, setEditando] = useState<string | null>(null);
  const [observacaoEditada, setObservacaoEditada] = useState("");
  const [salvando, setSalvando] = useState(false);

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

  const iniciarEdicao = (devolucao: DevolucaoCard) => {
    setEditando(devolucao.chave);
    setObservacaoEditada(devolucao.observacao);
  };

  const cancelarEdicao = () => {
    setEditando(null);
    setObservacaoEditada("");
  };

  const salvarObservacao = async (devolucao: DevolucaoCard) => {
    if (!devolucao.numeroNfd) {
      toast.error(msg("Não foi possível identificar o número da NFD para atualizar."));
      return;
    }

    setSalvando(true);
    try {
      const { error: erroBanco } = await db
        .from("devolucoes")
        .update({ obs: observacaoEditada.trim() || null })
        .eq("numero_nfd", devolucao.numeroNfd);

      if (erroBanco) throw new Error(erroBanco.message);

      await queryClient.invalidateQueries({ queryKey: ["devolucoes"] });
      toast.success(msg("Observação atualizada."));
      cancelarEdicao();
    } catch (erro) {
      toast.error(
        erro instanceof Error
          ? erro.message
          : msg("Não foi possível salvar a observação."),
      );
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog
      open={open}
      onOpenChange={(aberto) => {
        onOpenChange(aberto);
        if (!aberto) {
          setBusca("");
          cancelarEdicao();
        }
      }}
    >
      <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {msg("Devoluções")}{" "}{devolucoes.length > 0 && `(${devolucoes.length})`}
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
            {msg("Add devolução")}</Button>
        </div>

        {busca.trim() && !isLoading && !isError && (
          <p className="text-xs text-muted-foreground">
            {filtradas.length} {msg("de")}{" "}{devolucoes.length} {msg("devolução(ões)")}</p>
        )}

        {isLoading ? (
          <p className="py-8 text-center text-sm text-muted-foreground">
            {msg("Carregando devoluções…")}</p>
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
            {filtradas.map((devolucao) => {
              const estaEditando = editando === devolucao.chave;

              return (
                <article
                  key={devolucao.chave}
                  className="min-w-0 space-y-3 rounded-lg border bg-card p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b pb-2">
                    <div>
                      <h3 className="font-display text-lg font-bold">
                        {msg("ID#")}{devolucao.numeroNfd || msg("NFD")}
                      </h3>
                      <p className="text-xs text-muted-foreground">
                        {msg("Chegou:")}{" "}{formatarData(devolucao.dataChegou)}
                      </p>
                    </div>
                    {devolucao.nfReferenciada && (
                      <span className="rounded bg-blue-50 px-2 py-1 text-xs font-medium text-blue-800">
                        {msg("NF ref.")}{" "}{devolucao.nfReferenciada}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1 text-sm">
                    <p>
                      <span className="text-muted-foreground">{msg("Destino:")}{" "}</span>
                      <strong>{devolucao.destino || "—"}</strong>
                    </p>
                    {devolucao.motivo && (
                      <p>
                        <span className="text-muted-foreground">{msg("Motivo:")}{" "}</span>
                        {devolucao.motivo}
                      </p>
                    )}
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase text-muted-foreground">
                      {msg("Produtos devolvidos")}</p>
                    {devolucao.produtos.length === 0 ? (
                      <p className="text-sm text-muted-foreground">
                        {msg("Nenhum produto informado.")}</p>
                    ) : (
                      devolucao.produtos.map((produto, indice) => (
                        <div
                          key={`${produto.sku}-${indice}`}
                          className="flex flex-wrap items-center justify-between gap-2 rounded-md border bg-muted/30 px-2 py-1.5 text-sm"
                        >
                          <span className="font-mono font-semibold">
                            {produto.sku || msg("SKU não informado")}
                          </span>
                          <span className="text-muted-foreground">
                            {msg("Qtd.:")}{" "}{produto.quantidade}
                          </span>
                        </div>
                      ))
                    )}
                  </div>

                  <div className="space-y-2 border-t pt-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-semibold uppercase text-muted-foreground">
                        {msg("Observação")}</span>
                      {!estaEditando && (
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          className="h-7 px-2"
                          onClick={() => iniciarEdicao(devolucao)}
                        >
                          <Pencil className="mr-1 h-3.5 w-3.5" />
                          {msg("Editar")}</Button>
                      )}
                    </div>

                    {estaEditando ? (
                      <div className="space-y-2">
                        <Textarea
                          rows={3}
                          value={observacaoEditada}
                          onChange={(evento) =>
                            setObservacaoEditada(evento.target.value)
                          }
                          placeholder={msg("Escreva uma observação para esta devolução")}
                        />
                        <div className="flex justify-end gap-2">
                          <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            onClick={cancelarEdicao}
                            disabled={salvando}
                          >
                            <X className="mr-1 h-4 w-4" />
                            {msg("Cancelar")}</Button>
                          <Button
                            type="button"
                            size="sm"
                            onClick={() => void salvarObservacao(devolucao)}
                            disabled={salvando}
                          >
                            <Save className="mr-1 h-4 w-4" />
                            {salvando ? msg("Salvando…") : msg("Salvar")}
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <p className="whitespace-pre-wrap text-sm text-muted-foreground">
                        {devolucao.observacao || msg("Sem observação.")}
                      </p>
                    )}
                  </div>

                  <div className="flex justify-end border-t pt-3">
                    <ExcluirDevolucaoButton numeroNfd={devolucao.numeroNfd} />
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </DialogContent>
    </Dialog>
  );
}