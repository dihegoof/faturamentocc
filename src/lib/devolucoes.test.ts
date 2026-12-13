import { describe, expect, it } from "vitest";
import { parseNFDText } from "./devolucoes";
import type { CatalogRow, Client } from "./cargo-api";
import { agruparDevolucoes as agruparDevolucoesLista } from "@/components/cargo/DevolucoesListaModal";

const catalog = [
  {
    id: "item-generico",
    code: "00000",
    sap_code: "92877",
    description: "CRYSTAL COPO 310ML SG 48UN CP 50CX PRD",
    short_name: "50 CXS COPO",
    boxes_per_pallet: 1,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "item-92520",
    code: "92520",
    sap_code: "92590",
    description: "CRYSTAL 1,5L COM GAS 06UN",
    short_name: null,
    boxes_per_pallet: 140,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "item-92536",
    code: "92536",
    sap_code: "92597",
    description: "CRYSTAL COPO 310/48 PRD",
    short_name: "COPO",
    boxes_per_pallet: 60,
    created_at: "2026-01-01T00:00:00Z",
  },
  {
    id: "item-92581",
    code: "92581",
    sap_code: "92601",
    description: "CRYSTAL 05L C/2 CP",
    short_name: null,
    boxes_per_pallet: 112,
    created_at: "2026-01-01T00:00:00Z",
  },
] as unknown as CatalogRow[];

const clients = [
  {
    id: "mcdonalds-jacarei",
    name: "MCDONALD'S - Jacareí - SP",
    cnpj: "49.319.411/0015-39",
  },
  {
    id: "destinatario",
    name: "FOUNTAIN AGUA MINERAL LTDA",
    cnpj: "10.622.118/0001-05",
  },
] as Client[];

const textoNfdReal = [
  "NATUREZA DA OPERAÇÃO PROTOCOLO DE AUTORIZAÇÃO DE USO",
  "DEVOLUCAO COMPRAS P/ COMERC",
  "49.319.411/0015-39",
  "10.622.118/0001-05",
  "Nº 000.826.856",
  "SÉRIE: 11",
  "DEVOLUCAO REF SUA NF 118255 MOTIVO A V ARIA",
  "0,00AGUA CRYSTAL COPO MB 48X310ML 0,00 457,65000 2.542,50 CX 150,0000000 16,9500005202 0,00",
].join("\n");

describe("lista de devoluções", () => {
  it("não mostra uma devolução excluída, inclusive para o admin que pode ler o histórico", () => {
    const cards = agruparDevolucoesLista([
      { id: "excluida", numero_nfd: "000826856-11", deleted_at: "2026-12-13T12:00:00Z" },
      { id: "ativa", numero_nfd: "000826857-11", deleted_at: null },
    ]);

    expect(cards.map((card) => card.numeroNfd)).toEqual(["000826857-11"]);
  });
});

describe("leitura da NFD", () => {
  it("lê a NFD anexada e encontra cliente, NF referenciada e SKU pelos dados cadastrados", () => {
    const resultado = parseNFDText(textoNfdReal, clients, catalog);

    expect(resultado.nf_number).toBe("000826856");
    expect(resultado.nf_serie).toBe("11");
    expect(resultado.nf_referenciada).toBe("118255");
    expect(resultado.client_id).toBe("mcdonalds-jacarei");
    expect(resultado.destino).toBe("MCDONALD'S - Jacareí - SP");
    expect(resultado.products).toHaveLength(1);
    expect(resultado.products[0]).toMatchObject({
      sku_nfd: "92536",
      produto_id: "item-92536",
      qtd_devolvida: 150,
    });
  });

  it("prioriza o nome do produto quando o código impresso pertence a outro item", () => {
    const texto = [
      "NATUREZA DA OPERAÇÃO",
      "DEVOLUCAO COMPRAS P/ COMERC",
      "49.319.411/0015-39",
      "Nº 000.000.123",
      "REF SUA NF 456789",
      "92520 AGUA CRYSTAL COPO MB 48X310ML 2 CX",
    ].join("\n");

    const resultado = parseNFDText(texto, clients, catalog);

    expect(resultado.products[0]?.sku_nfd).toBe("92536");
    expect(resultado.products[0]?.produto_id).toBe("item-92536");
    expect(resultado.products[0]?.qtd_devolvida).toBe(2);
  });

  it("aceita a abreviação Dev. no campo Natureza da Operação", () => {
    const texto = textoNfdReal.replace("DEVOLUCAO COMPRAS P/ COMERC", "DEV. COMPRAS P/ COMERC");

    expect(() => parseNFDText(texto, clients, catalog)).not.toThrow();
  });

  it("rejeita uma nota cuja Natureza da Operação não é Devolução ou Dev.", () => {
    const texto = textoNfdReal.replace("DEVOLUCAO COMPRAS P/ COMERC", "VENDA DE MERCADORIA");

    expect(() => parseNFDText(texto, clients, catalog)).toThrow(
      "Natureza da Operação deve ser Devolução ou Dev.",
    );
  });

  it("rejeita uma devolução sem NF de referência nas informações complementares", () => {
    const texto = textoNfdReal.replace("DEVOLUCAO REF SUA NF 118255 MOTIVO A V ARIA", "SEM REFERENCIA");

    expect(() => parseNFDText(texto, clients, catalog)).toThrow(
      "NF de referência não encontrada nas informações complementares",
    );
  });
});
