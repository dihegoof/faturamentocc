import { useEffect, useMemo, useRef, useState, type ChangeEvent } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, FileText, Upload, X } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { fetchCatalog, fetchClients } from "@/lib/cargo-api";
import { supabase } from "@/integrations/supabase/client";
import { NFD_FIXED, parseNFDText } from "@/lib/devolucoes";
import { extractPdfText } from "@/lib/pdf-text";
import { cn } from "@/lib/utils";

type ProdutoRevisao = {
  sku: string;
  quantidade: string;
};

type RevisaoNfd = {
  arquivo: string;
  numeroNfd: string;
  numeroNfReferenciada: string;
  clienteId: string;
  destino: string;
  dataChegou: string;
  motivo: string;
  observacao: string;
  produtos: ProdutoRevisao[];
};

const dataHoje = () => {
  const agora = new Date();
  const local = new Date(agora.getTime() - agora.getTimezoneOffset() * 60_000);
  return local.toISOString().slice(0, 10);
};

type ProdutoParserNfd = {
  sku_nfd?: string | null;
  descricao_nfd?: string | null;
  qtd_devolvida?: number | null;
};

type ProdutoCatalogoNfd = {
  code: string;
  description: string;
  short_name?: string | null;
  sap_code?: string | null;
};

const normalizarProdutoNfd = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

// Separa número de letra ("500ML" vira "500 ML"), para bater "500 ml" com "500ml".
const tokensProduto = (valor: string): string[] =>
  normalizarProdutoNfd(valor)
    .replace(/([A-Z])(\d)/g, "$1 $2")
    .replace(/(\d)([A-Z])/g, "$1 $2")
    .split(" ")
    .filter(Boolean);

// Palavras genéricas da NFD (unidades, cabeçalhos, dados fiscais) que não identificam produto.
const PALAVRAS_GENERICAS = new Set([
  "CX",
  "UN",
  "KG",
  "LT",
  "L",
  "ML",
  "DE",
  "DO",
  "DA",
  "COM",
  "SEM",
  "PARA",
  "PRODUTO",
  "PRODUTOS",
  "SERVICO",
  "DESCRICAO",
  "DADOS",
  "DATA",
  "EMITENTE",
  "RFG",
  "COMERCIO",
  "TRANSPORTES",
  "SERVICOS",
  "LTDA",
  "DEVOLUCAO",
  "COMPRAS",
  "COMERC",
  "NATUREZA",
  "OPERACAO",
  "CNPJ",
]);

const palavraValida = (palavra: string) =>
  !PALAVRAS_GENERICAS.has(palavra) && (palavra.length >= 2 || /\d/.test(palavra));

/** Quanto a descrição da NFD combina com um item do catálogo. Número pesa mais; palavra do catálogo ausente na NFD desconta. */
function pontuarItem(item: ProdutoCatalogoNfd, palavrasNfd: Set<string>): number {
  const termos = new Set(
    tokensProduto(`${item.description} ${item.short_name ?? ""}`).filter(palavraValida),
  );

  let pontos = 0;
  termos.forEach((termo) => {
    if (palavrasNfd.has(termo)) {
      pontos += /\d/.test(termo) ? 5 : 2;
    } else {
      pontos -= 1;
    }
  });
  return pontos;
}

/** Só devolve o item quando há um vencedor claro. Empate ou pontuação baixa deixa o SKU para a pessoa escolher. */
function acharItemPorDescricao(
  descricao: string,
  catalogo: ProdutoCatalogoNfd[],
): ProdutoCatalogoNfd | undefined {
  const palavrasNfd = new Set(tokensProduto(descricao).filter(palavraValida));
  if (palavrasNfd.size === 0) return undefined;

  const ranking = catalogo
    .map((item) => ({ item, pontos: pontuarItem(item, palavrasNfd) }))
    .sort((a, b) => b.pontos - a.pontos);

  const melhor = ranking[0];
  const segundo = ranking[1];
  if (!melhor || melhor.pontos < 3) return undefined;
  if (segundo && segundo.pontos === melhor.pontos) return undefined;
  return melhor.item;
}

function extrairProdutosRevisao(
  catalogo: ProdutoCatalogoNfd[],
  produtosParser: ProdutoParserNfd[],
): ProdutoRevisao[] {
  const produtos: ProdutoRevisao[] = [];

  produtosParser.forEach((linha) => {
    const descricao = String(linha.descricao_nfd ?? "").trim();
    const quantidade = Number(linha.qtd_devolvida ?? 0);
    if (!descricao && !(quantidade > 0)) return;

    const item = acharItemPorDescricao(descricao, catalogo);
    produtos.push({
      sku: item?.code ?? "",
      quantidade: quantidade > 0 ? String(quantidade) : "",
    });
  });

  return produtos;
}

export function DevolucoesModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (aberto: boolean) => void;
}) {
  const queryClient = useQueryClient();
  const fileRef = useRef<HTMLInputElement>(null);
  const [revisao, setRevisao] = useState<RevisaoNfd | null>(null);
  const [lendo, setLendo] = useState(false);
  const [salvando, setSalvando] = useState(false);
  const [progresso, setProgresso] = useState(0);
  const escolhendoArquivo = useRef(false);

  const liberarEscolha = () => {
    escolhendoArquivo.current = false;
  };

  useEffect(() => {
    const input = fileRef.current;
    if (!input) return;
    input.addEventListener("cancel", liberarEscolha);
    return () => input.removeEventListener("cancel", liberarEscolha);
  }, [revisao]);

  const aoMudarAberto = (aberto: boolean) => {
    if (!aberto && (lendo || escolhendoArquivo.current)) return;
    onOpenChange(aberto);
  };

  const { data: clientes = [], isLoading: carregandoClientes } = useQuery({
    queryKey: ["clients"],
    queryFn: fetchClients,
    enabled: open,
  });

  const { data: catalogo = [], isLoading: carregandoCatalogo } = useQuery({
    queryKey: ["catalog"],
    queryFn: fetchCatalog,
    enabled: open,
  });

  useEffect(() => {
    let interval: NodeJS.Timeout;
    if (lendo) {
      setProgresso(10);
      interval = setInterval(() => {
        setProgresso((prev) => (prev < 90 ? prev + 10 : 90));
      }, 300);
    } else {
      setProgresso(0);
    }
    return () => clearInterval(interval);
  }, [lendo]);

  const avisos = useMemo(() => {
    if (!revisao) return [];
    const lista: string[] = [];
    if (!revisao.numeroNfd.trim()) lista.push("Número da NFD/Série não identificado.");
    if (!revisao.clienteId) lista.push("Cliente não identificado pelo CNPJ da nota.");
    if (!revisao.produtos.length) lista.push("Nenhum produto foi identificado na NFD.");
    revisao.produtos.forEach((produto, indice) => {
      if (!produto.sku) lista.push(`SKU não vinculado para produto ${indice + 1}.`);
      if (!produto.quantidade || Number(produto.quantidade) <= 0) {
        lista.push(`Quantidade inválida no produto ${indice + 1}.`);
      }
    });
    return lista;
  }, [revisao]);

  const alterarRevisao = <K extends keyof RevisaoNfd>(campo: K, valor: RevisaoNfd[K]) => {
    setRevisao((prev) => (prev ? { ...prev, [campo]: valor } : prev));
  };

  const lerArquivo = async (arquivo: File) => {
    setLendo(true);
    try {
      const texto = await extractPdfText(arquivo);
      const dados = parseNFDText(texto, clientes, catalogo);

      const nfNum = texto.match(/Nº\s*(\d{3}\.\d{3}\.\d{3})/)?.[1]?.replace(/\./g, "") ?? "";
      const serie = texto.match(/S[ÉE]RIE\s*[:.]?\s*(\d+)/i)?.[1] ?? "";
      const numeroFinal = serie ? `${nfNum}-${serie}` : nfNum;

      const cnpjNota = texto.match(/\d{2}\.\d{3}\.\d{3}\/\d{4}-\d{2}/)?.[0] ?? "";
      const cliente = clientes.find(
        (c) => c.cnpj === cnpjNota || c.cnpj === cnpjNota.replace(/\D/g, ""),
      );

      setRevisao({
        arquivo: arquivo.name,
        numeroNfd: numeroFinal,
        numeroNfReferenciada: dados.nf_referenciada || "",
        clienteId: cliente?.id || "",
        destino: cliente?.name || dados.destino,
        dataChegou: dataHoje(),
        motivo: texto.match(/MOTIVO\s+(.+)/i)?.[1] || "",
        observacao: "",
        produtos: extrairProdutosRevisao(catalogo, dados.products ?? []),
      });
      setProgresso(100);
    } catch (err) {
      toast.error((err as Error).message || "Falha ao processar PDF.");
      console.error(err);
    } finally {
      setLendo(false);
    }
  };

  const gravarDevolucao = async () => {
    if (!revisao) return;

    if (avisos.length > 0) {
      toast.warning("Revise os campos indicados antes de gravar.");
      return;
    }

    const registros = revisao.produtos.map((produto) => ({
      status: "aguardando_validacao",
      data_chegou: revisao.dataChegou,
      numero_nfd: revisao.numeroNfd,
      numero_nf_referenciada: revisao.numeroNfReferenciada || null,
      destino: revisao.destino,
      sku: produto.sku,
      qtd_devolvida: Number(produto.quantidade),
      motivo_devolucao: revisao.motivo.trim() || null,
      obs: revisao.observacao.trim() || null,
    }));

    setSalvando(true);
    try {
      const banco = supabase as unknown as {
        from: (nomeTabela: string) => {
          insert: (
            linhas: Record<string, unknown>[],
          ) => PromiseLike<{ error: { message: string } | null }>;
        };
      };

      const { error } = await banco.from("devolucoes").insert(registros);
      if (error) throw new Error(error.message);

      await queryClient.invalidateQueries({ queryKey: ["devolucoes"] });
      toast.success("Devolução gravada com sucesso.");
      setRevisao(null);
      onOpenChange(false);
    } catch (erro) {
      toast.error((erro as Error).message || "Não foi possível gravar a devolução.");
    } finally {
      setSalvando(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={aoMudarAberto}>
      <DialogContent
        className="max-h-[90vh] max-w-4xl overflow-y-auto"
        onFocusOutside={(e) => e.preventDefault()}
        onPointerDownOutside={(e) => e.preventDefault()}
        onInteractOutside={(e) => {
          if (lendo || escolhendoArquivo.current) e.preventDefault();
        }}
      >
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {revisao ? "Revisar devolução" : "Adicionar devolução"}
          </DialogTitle>
        </DialogHeader>

        {!revisao ? (
          <div className="space-y-4">
            {lendo ? (
              <div className="space-y-2">
                <div className="text-sm font-medium">Processando NFD... {progresso}%</div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-secondary">
                  <div
                    className="h-full bg-primary transition-all"
                    style={{ width: `${progresso}%` }}
                  />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => {
                  escolhendoArquivo.current = true;
                  setTimeout(liberarEscolha, 120_000);
                  fileRef.current?.click();
                }}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-10 hover:bg-muted"
              >
                <Upload className="h-8 w-8 text-muted-foreground" />
                <span className="font-semibold">Selecionar PDF da NFD</span>
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              className="hidden"
              accept=".pdf,application/pdf"
              onChange={(e) => {
                escolhendoArquivo.current = false;
                const arquivo = e.target.files?.[0];
                e.target.value = "";
                if (arquivo) void lerArquivo(arquivo);
              }}
            />
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Número da NFD (Nº-Série)</Label>
                <Input
                  value={revisao.numeroNfd}
                  onChange={(e) => alterarRevisao("numeroNfd", e.target.value)}
                />
              </div>
              <div className="space-y-1">
                <Label>Data de chegada</Label>
                <Input
                  type="date"
                  value={revisao.dataChegou}
                  onChange={(e) => alterarRevisao("dataChegou", e.target.value)}
                />
              </div>
            </div>

            <div className="space-y-1">
              <Label>Destino/Cliente</Label>
              <Input value={revisao.destino} readOnly className="bg-muted" />
            </div>

            <div className="rounded border p-3">
              <Label>Produtos</Label>
              <div className="mt-2 space-y-2">
                {revisao.produtos.map((p, i) => (
                  <div
                    key={i}
                    className="grid gap-2 sm:grid-cols-[minmax(0,1fr)_120px]"
                  >
                    <div className="space-y-1">
                      <Label htmlFor={`dev-sku-${i}`}>SKU do catálogo</Label>
                      <Input
                        id={`dev-sku-${i}`}
                        value={p.sku}
                        placeholder="SKU"
                        onChange={(e) => {
                          const produtos = revisao.produtos.map((produto, indice) =>
                            indice === i ? { ...produto, sku: e.target.value } : produto,
                          );
                          alterarRevisao("produtos", produtos);
                        }}
                      />
                    </div>
                    <div className="space-y-1">
                      <Label htmlFor={`dev-quantidade-${i}`}>Quantidade</Label>
                      <Input
                        id={`dev-quantidade-${i}`}
                        type="number"
                        min="0"
                        step="any"
                        value={p.quantidade}
                        onChange={(e) => {
                          const produtos = revisao.produtos.map((produto, indice) =>
                            indice === i
                              ? { ...produto, quantidade: e.target.value }
                              : produto,
                          );
                          alterarRevisao("produtos", produtos);
                        }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            </div>

            <div className="space-y-1">
              <Label htmlFor="dev-observacao">Observação</Label>
              <Textarea
                id="dev-observacao"
                rows={3}
                value={revisao.observacao}
                onChange={(e) => alterarRevisao("observacao", e.target.value)}
                placeholder="Observação adicional sobre esta devolução"
              />
            </div>

            {avisos.length > 0 && (
              <div className="rounded bg-destructive/10 p-3 text-xs text-destructive">
                {avisos.map((aviso, i) => (
                  <div key={i}>• {aviso}</div>
                ))}
              </div>
            )}
          </div>
        )}

        <DialogFooter>
          <Button
            variant="outline"
            onClick={() => {
              setRevisao(null);
              onOpenChange(false);
            }}
            disabled={salvando}
          >
            Cancelar
          </Button>
          <Button
            onClick={() => void gravarDevolucao()}
            disabled={!revisao || avisos.length > 0 || salvando}
          >
            {salvando ? "Gravando…" : "Gravar Devolução"}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}