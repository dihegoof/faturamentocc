import { type Client, type CatalogRow } from "./cargo-api";

export const NFD_FIXED = {
  cnpj: "49319411001539",
  natureza: "DEVOLUCAO COMPRAS P/ COMERC",
};

// Remove acentos e caracteres especiais para comparação
const normalize = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");

export function parseNFDText(text: string, clients: Client[], catalog: CatalogRow[]) {
  const normaliza = (valor: string) =>
    valor
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase()
      .replace(/[^A-Z0-9]+/g, " ")
      .trim();

  const cnpjsNaNota = [...text.matchAll(/\b\d{2}\.?\d{3}\.?\d{3}\/?\d{4}-?\d{2}\b/g)]
    .map(([cnpj]) => cnpj.replace(/\D/g, ""));

  const hasNatureza = normaliza(text).includes(normaliza(NFD_FIXED.natureza));
  const hasCnpj = cnpjsNaNota.includes(NFD_FIXED.cnpj);

  if (!hasNatureza || !hasCnpj) {
    throw new Error("Nota inválida: CNPJ do emitente ou Natureza da Operação não conferem.");
  }

  const nfNumber = text.match(/Nº\s*(\d{3}\.\d{3}\.\d{3})/)?.[1]?.replace(/\./g, "") || "";
  const nfReferenciada = text.match(/REF\s*SUA\s*NF\s*(\d+)/i)?.[1] || "";

  const client = clients.find((c) => {
    const cnpjCliente = (c.cnpj ?? "").replace(/\D/g, "");
    return (
      cnpjCliente !== NFD_FIXED.cnpj &&
      cnpjsNaNota.includes(cnpjCliente)
    );
  });

  // 3. Produtos (ajuste regex para pegar descrição seguida de qtd)
  const productMatches = [...text.matchAll(/(.+)\s+(\d+(?:,\d+)?)\s*(CX|UN|KG|LT)/gi)];

  const products = productMatches.map(m => {
    const descNfd = (m[1] ?? "").trim();
    const qtd = parseFloat((m[2] ?? "0").replace(",", "."));
    const descNorm = normalize(descNfd);

    // Busca por similaridade: tenta encontrar SKU do catálogo que contenha parte da descrição
    const catalogMatch = catalog.find(c =>
      descNorm.includes(normalize(c.description).substring(0, 8)) ||
      descNorm.includes(normalize(c.short_name ?? "").substring(0, 8))
    );

    return {
      sku_nfd: catalogMatch?.code ?? null,
      descricao_nfd: descNfd,
      qtd_devolvida: qtd,
      produto_id: catalogMatch?.id ?? null,
      status_correspondencia: catalogMatch ? "corresponde" : "pendente"
    };
  });

  return { nf_number: nfNumber, nf_referenciada: nfReferenciada, client_id: client?.id ?? null, destino: client?.name ?? "RFG", products };
}