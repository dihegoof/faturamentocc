import { type Client, type CatalogRow } from "./cargo-api";

export const NFD_FIXED = {
  cnpj: "49319411001539",
  natureza: "DEVOLUCAO COMPRAS P/ COMERC",
};

const normalizarPalavras = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

// Separa número de letra ("48X310ML" vira "48 X 310 ML").
const tokensProduto = (valor: string): string[] =>
  normalizarPalavras(valor)
    .replace(/([A-Z])(\d)/g, "$1 $2")
    .replace(/(\d)([A-Z])/g, "$1 $2")
    .split(" ")
    .filter(Boolean);

const PALAVRAS_GENERICAS = new Set([
  "CX", "UN", "KG", "LT", "L", "ML", "DE", "DO", "DA", "COM", "SEM",
  "PARA", "PRODUTO", "PRODUTOS", "SERVICO", "DESCRICAO", "DADOS", "DATA",
  "EMITENTE", "RFG", "COMERCIO", "TRANSPORTES", "SERVICOS", "LTDA", "DEVOLUCAO",
  "COMPRAS", "COMERC", "NATUREZA", "OPERACAO", "CNPJ",
]);

const palavraValida = (palavra: string) =>
  !PALAVRAS_GENERICAS.has(palavra) && (palavra.length >= 2 || /\d/.test(palavra));

type ItemCatalogo = {
  code: string;
  description: string;
  short_name?: string | null;
  sap_code?: string | null;
};

/** Código impresso tem prioridade; sem código, números e palavras da descrição decidem. */
export function matchCatalogProduct<T extends ItemCatalogo>(
  descricao: string,
  catalogo: T[],
): T | undefined {
  const codigosNaLinha = new Set(descricao.match(/\b\d{4,}\b/g) ?? []);
  const porCodigo = catalogo.find((item) =>
    [item.code, item.sap_code].some(
      (code) => code && /[1-9]/.test(String(code)) && codigosNaLinha.has(String(code)),
    ),
  );
  if (porCodigo) return porCodigo;

  // Valores fiscais ao redor da descrição não podem virar característica do produto
  // (ex.: o "50" de 2.542,50 não pode identificar uma caixa com 50 unidades).
  const descricaoLimpa = descricao
    .replace(/\b\d{1,3}(?:[.,]\d{3})+(?:[.,]\d+)*\b/g, " ")
    .replace(/\b\d+[.,]\d+\b/g, " ")
    .replace(/\b\d{6,}\b/g, " ");
  const palavrasNfd = new Set(tokensProduto(descricaoLimpa).filter(palavraValida));
  if (!palavrasNfd.size) return undefined;

  const ranking = catalogo
    .map((item) => {
      const termos = new Set(
        tokensProduto(`${item.description} ${item.short_name ?? ""}`).filter(palavraValida),
      );
      let pontos = 0;
      termos.forEach((termo) => {
        pontos += palavrasNfd.has(termo) ? (/\d/.test(termo) ? 5 : 2) : -1;
      });
      return { item, pontos };
    })
    .sort((a, b) => b.pontos - a.pontos);

  const melhor = ranking[0];
  const segundo = ranking[1];
  if (!melhor || melhor.pontos < 3) return undefined;
  if (segundo && segundo.pontos === melhor.pontos) return undefined;
  return melhor.item;
}

function extrairLinhaProduto(line: string): { descricao: string; quantidade: number } | null {
  // Layout mais comum: descrição, quantidade e unidade ("... 2 CX").
  const quantidadeAntes = line.match(/(.+)\s+(\d+(?:,\d+)?)\s*(CX|UN|KG|LT)\b/i);
  if (quantidadeAntes) {
    return {
      descricao: (quantidadeAntes[1] ?? "").trim(),
      quantidade: Number((quantidadeAntes[2] ?? "0").replace(",", ".")),
    };
  }

  // A NFD 826856-11 traz a unidade antes da quantidade ("... CX 150,0000000").
  const unidadeAntes = line.match(/(.+?)(?:\s+|\d)(?:CX|UN|KG|LT)\s*(\d+(?:,\d+)?)\b/i);
  if (!unidadeAntes) return null;
  return {
    descricao: (unidadeAntes[1] ?? "").trim(),
    quantidade: Number((unidadeAntes[2] ?? "0").replace(",", ".")),
  };
}

export function parseNFDText(text: string, clients: Client[], catalog: CatalogRow[]) {
  const cnpjsNaNota = [...text.matchAll(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g)]
    .map(([cnpj]) => cnpj.replace(/\D/g, ""));

  const hasNatureza = normalizarPalavras(text).includes(normalizarPalavras(NFD_FIXED.natureza));
  const hasCnpj = cnpjsNaNota.includes(NFD_FIXED.cnpj);

  if (!hasNatureza || !hasCnpj) {
    throw new Error("Nota inválida: CNPJ do emitente ou Natureza da Operação não conferem.");
  }

  const nfNumber = text.match(/Nº\s*(\d{3}\.\d{3}\.\d{3})/)?.[1]?.replace(/\./g, "") || "";
  const nfReferenciada = text.match(/REF\s*SUA\s*NF\s*(\d+)/i)?.[1] || "";

  const client = clients.find((c) => {
    const cnpjCliente = (c.cnpj ?? "").replace(/\D/g, "");
    return cnpjCliente !== NFD_FIXED.cnpj && cnpjsNaNota.includes(cnpjCliente);
  });

  const products = text.split(/\r?\n/).flatMap((line) => {
    const linha = extrairLinhaProduto(line);
    if (!linha) return [];
    const catalogMatch = matchCatalogProduct(linha.descricao, catalog);
    return [{
      sku_nfd: catalogMatch?.code ?? null,
      descricao_nfd: linha.descricao,
      qtd_devolvida: linha.quantidade,
      produto_id: catalogMatch?.id ?? null,
      status_correspondencia: catalogMatch ? "corresponde" : "pendente",
    }];
  });

  return {
    nf_number: nfNumber,
    nf_referenciada: nfReferenciada,
    client_id: client?.id ?? null,
    destino: client?.name ?? "RFG",
    products,
  };
}
