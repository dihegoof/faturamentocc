import notasReais from "./devolucoes-pdf-fixtures.json";
import { describe, expect, it } from "vitest";
import { matchCatalogProduct, parseNFDText } from "./devolucoes";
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
  "INFORMAÇÕES COMPLEMENTARES",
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
      sku_nfd: "00000",
      produto_id: "item-generico",
      qtd_devolvida: 150,
    });
  });

  it("prioriza o nome do produto quando o código impresso pertence a outro item", () => {
    const texto = [
      "NATUREZA DA OPERAÇÃO",
      "DEVOLUCAO COMPRAS P/ COMERC",
      "49.319.411/0015-39",
      "Nº 000.000.123",
      "INFORMAÇÕES COMPLEMENTARES",
      "REF SUA NF 456789",
      "92520 AGUA CRYSTAL COPO MB 48X310ML 2 CX",
    ].join("\n");

    const resultado = parseNFDText(texto, clients, catalog);

    expect(resultado.products[0]?.sku_nfd).toBe("00000");
    expect(resultado.products[0]?.produto_id).toBe("item-generico");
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

  it("aceita uma devolução sem NF de referência nas informações complementares", () => {
    const texto = textoNfdReal.replace("DEVOLUCAO REF SUA NF 118255 MOTIVO A V ARIA", "SEM REFERENCIA");

    expect(parseNFDText(texto, clients, catalog).nf_referenciada).toBe("");
  });
});

const noveProdutos = [
  ["92527", "CRYSTAL PET500ML S/G 12UN FL PRD"],
  ["92522", "CRYSTAL PET 500ML C/G 12UN FL PRD"],
  ["92521", "CRYSTAL PET1,5L S/G 06UN FL PRD"],
  ["92520", "CRYSTAL PET1,5L C/G 06UN FL PRD"],
  ["92581", "CRYSTAL 05L C/2 PRD"],
  ["00000", "CRYSTAL COPO 310ML SG 48UN CP 50CX PRD"],
  ["92536", "CRYSTAL COPO 310/48 PRD"],
  ["92909", "CRYSTAL COPO 200ML SG 48UN PD"],
  ["92670", "CRYSTAL PET 1,5L S/G 08UN PROMO FI PRD"],
].map(([code, description]) => ({ code: code!, description: description! }));

describe("tipos de produto do faturamento", () => {
  it.each([
    ["AGUA CRYST S/GAS GAR 12X510ML", "92527"],
    ["CRYSTAL 510ML COM GAS 12UN", "92522"],
    ["CRYSTAL 1,5L SEM GAS", "92521"],
    ["CRYSTAL 1.5L COM GAS", "92520"],
    ["CRYSTAL 5 LITROS", "92581"],
    ["AGUA CRYSTAL COPO MB 48X310ML", "00000"],
    ["COPO 310ML 50CXS", "00000"],
    ["COPO 310ML 60CXS", "92536"],
    ["CRYSTAL COPO 200ML", "92909"],
    ["CRYSTAL 1,5L SEM GAS PROMO", "92670"],
    ["92522", "92522"],
  ])("%s corresponde a %s", (nome, sku) => {
    expect(matchCatalogProduct(nome, noveProdutos)?.code).toBe(sku);
  });
  it.each(["CRYSTAL 500ML", "PALLET FOUNTAIN", "220110000192522", "CRYSTAL 310ML"])(
    "não inventa SKU para %s", (nome) => expect(matchCatalogProduct(nome, noveProdutos)).toBeUndefined(),
  );
  it("não trata 50 caixas devolvidas como tipo de copo MB", () => {
    const texto = textoNfdReal.replace(/0,00AGUA.*$/, "CRYSTAL COPO 310ML 50 CX");
    expect(parseNFDText(texto, clients, noveProdutos as CatalogRow[]).products[0]?.sku_nfd).toBe("92536");
  });
  it("mantém referência com série e quantidade com milhar", () => {
    const texto = textoNfdReal.replace("DEVOLUCAO REF SUA NF 118255 MOTIVO A V ARIA", "Devolucao total NF 000116409-2 06.11.2026")
      .replace(/0,00AGUA.*$/, "CRYSTAL 500ML COM GAS 12UN CP CX 4.368,0000000");
    const dados = parseNFDText(texto, clients, noveProdutos as CatalogRow[]);
    expect(dados.nf_referenciada).toBe("000116409-2");
    expect(dados.products[0]).toMatchObject({ sku_nfd: "92522", qtd_devolvida: 4368 });
  });
  it.each(["DEV.", "DEVO.", "Devolução", "Dev.compra"])("aceita natureza %s sem referência", (natureza) => {
    const texto = textoNfdReal.replace("DEVOLUCAO COMPRAS P/ COMERC", natureza)
      .replace("DEVOLUCAO REF SUA NF 118255 MOTIVO A V ARIA", "Nro.Fatura: 123456");
    expect(parseNFDText(texto, clients, catalog).nf_referenciada).toBe("");
  });
});


describe("regressão das cinco notas pelo texto extraído no navegador", () => {
  const esperado: Record<string, [string | null, number, string]> = {
    "NFD110817-11.pdf": ["92527", 168, ""],
    "NFD826856-11-3.pdf": ["00000", 150, "118255"],
    "NFd110274-5_002.pdf": ["92522", 4368, "000116409-2"],
    "NFD826243-11.pdf": ["00000", 50, "118160"],
    "NFD834103.pdf": [null, 440, ""],
  };
  it.each(notasReais)("$name: identifica produto, quantidade e referência", ({ name, text }) => {
    const dados = parseNFDText(text, clients, noveProdutos as CatalogRow[]);
    expect(dados.products).toHaveLength(1);
    expect([dados.products[0]?.sku_nfd, dados.products[0]?.qtd_devolvida, dados.nf_referenciada]).toEqual(esperado[name]);
  });
  it("preserva todos os SKUs numa nota com múltiplos produtos", () => {
    const dados = parseNFDText(textoNfdReal + "\nCRYSTAL 500ML SEM GAS 12UN 10 CX", clients, noveProdutos as CatalogRow[]);
    expect(dados.products.map((produto) => [produto.sku_nfd, produto.qtd_devolvida])).toEqual([["00000", 150], ["92527", 10]]);
  });
});
