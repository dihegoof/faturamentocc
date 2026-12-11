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

function extrairProdutosRevisao(
  texto: string,
  catalogo: ProdutoCatalogoNfd[],
  produtosParser: ProdutoParserNfd[],
): ProdutoRevisao[] {
  const inicioTabela = texto.search(
    /C[ÓO]D\.?\s*PRODUTO[\s\S]{0,180}DESCRI[ÇC][ÃA]O\s+DO\s+PRODUTO/i,
  );

  let tabela = inicioTabela >= 0 ? texto.slice(inicioTabela) : texto;
  const fimTabela = tabela.search(/DADOS ADICIONAIS|RESERVADO AO FISCO/i);
  if (fimTabela >= 0) tabela = tabela.slice(0, fimTabela);

  const quantidadesNaTabela = [
    ...tabela.matchAll(
      /(?:^|[^A-Z])(?:CX|UN|KG|LT)\s*[:\-]?\s*(\d{1,3}(?:\.\d{3})*(?:,\d+)?|\d+(?:[.,]\d+)?)/gi,
    ),
  ]
    .map((match) =>
      Number((match[1] ?? "").replace(/\./g, "").replace(",", ".")),
    )
    .filter((quantidade) => Number.isFinite(quantidade) && quantidade > 0);

  const quantidadeTabela = quantidadesNaTabela.at(-1);
  const textoNormalizado = normalizarProdutoNfd(tabela);
  const textoCompacto = textoNormalizado.replace(/\s/g, "");
  const palavrasTexto = new Set(textoNormalizado.split(" "));
  const ignorar = new Set([
    "AGUA",
    "CRYSTAL",
    "PRODUTO",
    "PRODUTOS",
    "SERVICO",
    "DESCRICAO",
    "EMITENTE",
    "DADOS",
    "DATA",
    "CX",
    "UN",
  ]);

  const pontuarProduto = (item: ProdutoCatalogoNfd) => {
    const termos = [
      ...new Set(
        [item.description, item.short_name ?? ""]
          .flatMap((valor) => normalizarProdutoNfd(valor).split(" "))
          .filter((palavra) => palavra.length >= 3 && !ignorar.has(palavra)),
      ),
    ];

    return termos.reduce((total, palavra) => {
      const encontrado =
        palavrasTexto.has(palavra) ||
        textoCompacto.includes(palavra.replace(/\s/g, ""));
      if (!encontrado) return total;

      if (/\d/.test(palavra)) return total + 5;
      if (palavra === "COPO") return total + 4;
      return total + 2;
    }, 0);
  };

  const candidatos = catalogo
    .map((item) => ({ item, pontuacao: pontuarProduto(item) }))
    .filter((candidato) => candidato.pontuacao > 0)
    .sort((a, b) => b.pontuacao - a.pontuacao);

  const produtoParser =
    produtosParser.find(
      (produto) => Number(produto.qtd_devolvida ?? 0) > 0,
    ) ??
    produtosParser.find(
      (produto) => produto.descricao_nfd || produto.sku_nfd,
    );

  const skuParser = normalizarProdutoNfd(String(produtoParser?.sku_nfd ?? ""));
  const itemPorCodigo = catalogo.find((item) =>
    [item.code, item.sap_code ?? ""].some(
      (codigo) => normalizarProdutoNfd(codigo) === skuParser && !!skuParser,
    ),
  );

  const melhor = candidatos[0];
  const segundo = candidatos[1];
  const itemPorDescricao =
    melhor &&
    melhor.pontuacao >= 3 &&
    (!segundo || melhor.pontuacao > segundo.pontuacao)
      ? melhor.item
      : undefined;

  const itemCatalogo = itemPorCodigo ?? itemPorDescricao;
  const quantidadeParser = Number(produtoParser?.qtd_devolvida ?? 0);
  const quantidade =
    quantidadeTabela ??
    (Number.isFinite(quantidadeParser) && quantidadeParser > 0
      ? quantidadeParser
      : undefined);

  if (!itemCatalogo && quantidade === undefined) return [];

  return [
    {
      sku: itemCatalogo?.code ?? "",
      quantidade: quantidade === undefined ? "" : String(quantidade),
    },
  ];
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
      const cliente = clientes.find((c) => c.cnpj === cnpjNota || c.cnpj === cnpjNota.replace(/\D/g, ""));

      setRevisao({
        arquivo: arquivo.name,
        numeroNfd: numeroFinal,
        numeroNfReferenciada: dados.nf_referenciada || "",
        clienteId: cliente?.id || "",
        destino: cliente?.name || dados.destino,
        dataChegou: dataHoje(),
        motivo: texto.match(/MOTIVO\s+(.+)/i)?.[1] || "",
        observacao: "",
        produtos: extrairProdutosRevisao(
          texto,
          catalogo,
          dados.products ?? [],
        ),
      });
      setProgresso(100);
    } catch (err) {
      toast.error("Falha ao processar PDF.");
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
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-4xl overflow-y-auto">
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
                  <div className="h-full bg-primary transition-all" style={{ width: `${progresso}%` }} />
                </div>
              </div>
            ) : (
              <button
                type="button"
                onClick={() => fileRef.current?.click()}
                className="flex w-full flex-col items-center justify-center gap-2 rounded-lg border-2 border-dashed p-10 hover:bg-muted"
              >
                <Upload className="h-8 w-8 text-muted-foreground" />
                <span className="font-semibold">Selecionar PDF da NFD</span>
                <input ref={fileRef} type="file" className="hidden" accept=".pdf" onChange={(e) => e.target.files?.[0] && lerArquivo(e.target.files[0])} />
              </button>
            )}
          </div>
        ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-2 gap-4">
              <div className="space-y-1">
                <Label>Número da NFD (Nº-Série)</Label>
                <Input value={revisao.numeroNfd} onChange={(e) => alterarRevisao("numeroNfd", e.target.value)} />
              </div>
              <div className="space-y-1">
                <Label>Data de chegada</Label>
                <Input type="date" value={revisao.dataChegou} onChange={(e) => alterarRevisao("dataChegou", e.target.value)} />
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
                {avisos.map((aviso, i) => <div key={i}>• {aviso}</div>)}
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