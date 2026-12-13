import { describe, expect, it } from "vitest";
import { parseNFDText } from "./devolucoes";
import type { CatalogRow } from "./cargo-api";

const catalog = [
  {
    id: "item-generico",
    code: "99999",
    sap_code: null,
    description: "PRODUTO GENERICO",
    short_name: null,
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
    id: "item-92581",
    code: "92581",
    sap_code: "92601",
    description: "CRYSTAL 05L C/2 CP",
    short_name: null,
    boxes_per_pallet: 112,
    created_at: "2026-01-01T00:00:00Z",
  },
] as unknown as CatalogRow[];

describe("leitura da NFD", () => {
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
