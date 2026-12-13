import { describe, expect, it } from "vitest";
import { parseNFDText } from "./devolucoes";
import type { CatalogRow } from "./cargo-api";
import { agruparDevolucoes as agruparDevolucoesLista } from "@/components/cargo/DevolucoesListaModal";

const catalog = [
  {
    id: "item-generico",
    code: "99999",
    sap_code: null,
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
  it("lê a NFD 826856-11 com CX antes da quantidade e identifica o copo 310ML como 92536", () => {
    const texto = [
      "49.319.411/0015-39",
      "DEVOLUCAO COMPRAS P/ COMERC",
      "Nº 000.826.856",
      "DEVOLUCAO REF SUA NF 118255 MOTIVO A V ARIA",
      "0,00AGUA CRYSTAL COPO MB 48X310ML 0,00 457,65000 2.542,50 CX 150,0000000 16,9500005202 0,00",
    ].join("\n");

    const resultado = parseNFDText(texto, [], catalog);

    expect(resultado.nf_number).toBe("000826856");
    expect(resultado.nf_referenciada).toBe("118255");
    expect(resultado.products).toHaveLength(1);
    expect(resultado.products[0]).toMatchObject({
      sku_nfd: "92536",
      produto_id: "item-92536",
      qtd_devolvida: 150,
    });
  });

  it("usa o SKU impresso e não escolhe outro item quando o nome curto está vazio", () => {
    const texto = [
      "49.319.411/0015-39",
      "DEVOLUCAO COMPRAS P/ COMERC",
      "Nº 000.000.123",
      "REF SUA NF 456789",
      "92520 CRYSTAL 1,5L COM GÁS 06UN 2 CX",
      "CRYSTAL 05L C/2 CP 1 UN",
    ].join("\n");

    const resultado = parseNFDText(texto, [], catalog);

    expect(resultado.products.map((produto) => produto.sku_nfd)).toEqual(["92520", "92581"]);
    expect(resultado.products.map((produto) => produto.produto_id)).toEqual([
      "item-92520",
      "item-92581",
    ]);
    expect(resultado.products.map((produto) => produto.qtd_devolvida)).toEqual([2, 1]);
  });
});
