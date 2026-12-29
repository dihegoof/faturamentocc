import { type Client, type CatalogRow } from "./cargo-api";
import { msg } from "@/lib/messages";


export const NFD_FIXED = {
  cnpj: "49319411001539",
  natureza: "DEVOLUCAO",
};

const normalizarPalavras = (valor: string) =>
  valor
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ")
    .trim();

type ItemCatalogo = {
  code: string;
  description: string;
  short_name?: string | null;
  sap_code?: string | null;
};

/** Características do produto, nunca a quantidade devolvida ou valores fiscais. */
function tipoProduto(valor: string): string | undefined {
  const texto = valor.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  if (/PALLET|PALETE/.test(texto)) return undefined;
  if (/COPO/.test(texto)) {
    if (/200\s*ML|COPO\s*200/.test(texto)) return "copo200";
    if (/310\s*(?:ML|\/)|48\s*X\s*310|COPO\s*310/.test(texto)) {
      return /\bMB\b|50\s*(?:CX|CXS|CAIXAS)/.test(texto) ? "copo310-50" : "copo310-60";
    }
    return undefined;
  }
  const gas = /SEM\s*GAS|S\s*\/\s*G(?:AS)?\b|\bSG\b/.test(texto) ? "sem"
    : /COM\s*GAS|C\s*\/\s*G(?:AS)?\b|\bCG\b/.test(texto) ? "com" : undefined;
  if (/(?:500|510)\s*ML/.test(texto)) return gas ? `500-${gas}` : undefined;
  if (/1[,.]5\s*(?:L|LT|LITROS)?|1500\s*ML/.test(texto)) {
    return gas ? `1500-${gas}${/PROMO|\bPK\b/.test(texto) ? "-promo" : ""}` : undefined;
  }
  if (/\b0?5\s*(?:L\b|LT|LITROS)|5000\s*ML/.test(texto)) return "5000";
  return undefined;
}

/** Resolve um dos tipos conhecidos; códigos só são usados sem conflito de características. */
export function matchCatalogProduct<T extends ItemCatalogo>(descricao: string, catalogo: T[]): T | undefined {
  const tipo = tipoProduto(descricao);
  const candidatos = tipo ? catalogo.filter((item) =>
    tipoProduto(`${item.description} ${item.short_name ?? ""}`) === tipo,
  ) : [];
  if (candidatos.length === 1) return candidatos[0];

  // Somente códigos isolados: um sufixo de NCM/valor fiscal não é um SKU confiável.
  const codigos = new Set(descricao.match(/\b\d{4,}\b/g) ?? []);
  const porCodigo = (tipo ? candidatos : catalogo).filter((item) =>
    [item.code, item.sap_code].some((code) => code && /[1-9]/.test(code) && codigos.has(code)),
  );
  // Sem tipo reconhecido, não adivinhar produtos com descrição conflitante/incompleta.
  return porCodigo.length === 1 && (!/[A-Z]{3}/i.test(descricao) || tipo) ? porCodigo[0] : undefined;
}

function numeroBrasileiro(valor: string): number {
  return Number(valor.replace(/\./g, "").replace(",", "."));
}

function extrairLinhaProduto(line: string): { descricao: string; quantidade: number } | null {
  const numero = "(\\d+(?:\\.\\d{3})*(?:,\\d+)?)";
  const depois = line.match(new RegExp(`(.+?)(?:\\s+|\\d)(?:CX|UN|KG|LT)\\s*${numero}\\b`, "i"));
  const antes = depois ? null : line.match(new RegExp(`(.+)\\s+${numero}\\s+(CX|UN|KG|LT)\\b`, "i"));
  const resultado = depois ?? antes;
  if (!resultado) return null;
  // PDF pode colar valores fiscais à descrição. Remover esses valores antes do batimento.
  const descricao = (resultado[1] ?? "").trim().replace(/^0,00\s*/, "")
    .split(/\s+\d+(?:\.\d{3})*,\d{2,}(?=\s|$)/)[0]?.trim() ?? "";
  return { descricao, quantidade: numeroBrasileiro(resultado[2] ?? "0") };
}

function naturezaValida(text: string): boolean {
  const linhas = text.split(/\r?\n/);
  const indice = linhas.findIndex((linha) =>
    normalizarPalavras(linha).includes("NATUREZA DA OPERACAO"),
  );
  if (indice < 0) return false;

  // No DANFE, o valor costuma estar nas linhas imediatamente após o cabeçalho do campo.
  const campo = normalizarPalavras(linhas.slice(indice, indice + 4).join(" "));
  return /\b(?:DEVOLUCAO|DEV|DEVO)\b/.test(campo);
}

function extrairNfReferenciada(text: string): string {
  const adicionais = text.search(/INFORMA[ÇC][ÕO]ES\s+COMPLEMENTARES|DADOS\s+ADICIONAIS/i);
  if (adicionais < 0) return "";
  const campo = text.slice(adicionais).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase();
  const referencia = campo.match(
    /\b(?:REF\.?\s+(?:SUA\s+)?NF|NF\s+(?:DE\s+)?REFERENCIA(?:DA)?|DEVOLUCAO\s+(?:TOTAL\s+|PARCIAL\s+)?NF)\s*[:.]?\s*(\d[\d.]*)(?:\s*-\s*(\d+))?/,
  );
  if (!referencia) return "";
  return `${referencia[1]?.replace(/\./g, "") ?? ""}${referencia[2] ? `-${referencia[2]}` : ""}`;
}

export function parseNFDText(text: string, clients: Client[], catalog: CatalogRow[]) {
  if (!naturezaValida(text)) {
    throw new Error(msg("Nota inválida: a Natureza da Operação deve ser Devolução ou Dev."));
  }

  const nfReferenciada = extrairNfReferenciada(text);

  const cnpjsNaNota = [...text.matchAll(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g)]
    .map(([cnpj]) => cnpj.replace(/\D/g, ""));
  const cnpjEmitente = cnpjsNaNota[0] ?? "";
  if (!cnpjEmitente) {
    throw new Error(msg("Nota inválida: CNPJ de quem está devolvendo não identificado."));
  }

  // No DANFE, o primeiro CNPJ é o do emitente: a empresa que está fazendo a devolução.
  const client = clients.find(
    (c) => (c.cnpj ?? "").replace(/\D/g, "") === cnpjEmitente,
  );

  const nfNumber = text.match(/Nº\s*(\d{3}\.\d{3}\.\d{3})/)?.[1]?.replace(/\./g, "") || "";
  const nfSerie = text.match(/S[ÉE]RIE\s*[:.]?\s*(\d+)/i)?.[1] || "";

  const products = [];
  let descricaoAnterior = "";
  let linhasPendentes = 0;
  for (const line of text.split(/\r?\n/)) {
    const temDescricao = /\b(?:CRYST(?:AL)?|PALLET|PALETE)\b/i.test(line);
    if (temDescricao) { descricaoAnterior = ""; linhasPendentes = 0; }
    const linha = extrairLinhaProduto(descricaoAnterior ? `${descricaoAnterior} ${line}` : line);
    if (!linha) {
      if (temDescricao) { descricaoAnterior = line; linhasPendentes = 0; }
      else if (descricaoAnterior && ++linhasPendentes > 4) descricaoAnterior = "";
      continue;
    }
    descricaoAnterior = "";
    const catalogMatch = matchCatalogProduct(linha.descricao, catalog);
    products.push({
      sku_nfd: catalogMatch?.sap_code ?? catalogMatch?.code ?? null,
      descricao_nfd: linha.descricao,
      qtd_devolvida: linha.quantidade,
      produto_id: catalogMatch?.id ?? null,
      status_correspondencia: catalogMatch ? "corresponde" : "pendente",
    });
  }

  return {
    nf_number: nfNumber,
    nf_serie: nfSerie,
    nf_referenciada: nfReferenciada,
    cnpj_emitente: cnpjEmitente,
    client_id: client?.id ?? null,
    destino: client?.name ?? "",
    products,
  };
}
