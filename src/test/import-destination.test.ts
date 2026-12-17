import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedLoad } from "@/lib/cargo";

const { from, rpc } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from, rpc } }));

import { importLoads } from "@/lib/cargo-api";

const clients = [
  { center_code: "BFGF", name: "CD Embu - SP" },
  { center_code: "BFAG", name: "SPAL - CD BH / PAMPULHA" },
];

function load(overrides: Partial<ParsedLoad> = {}): ParsedLoad {
  return {
    load_date: "2026-12-16",
    load_number: "32",
    origin: "B0AC",
    destination_code: "BFGF",
    destination: "CD BH",
    carrier: "EGSC",
    plate: "TZN6D62",
    dt: "107050724",
    pallets: 12,
    products: [{ code: "92527", description: "CRYSTAL 500ML SEM GÁS 12UN", boxes: 2016, pallets: 12 }],
    warnings: [],
    ...overrides,
  };
}

function directoryQueries() {
  return {
    select: () => ({
      order: async (column: string) => ({
        data: column === "name" ? clients : [],
        error: null,
      }),
    }),
  };
}

describe("destino na importação da Remessa", () => {
  beforeEach(() => {
    from.mockReset();
    rpc.mockReset();
  });

  it("não consulta nem grava cargas quando centro e nome pertencem a clientes diferentes", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    from.mockImplementation((table: string) => {
      if (table === "products" || table === "clients") return directoryQueries();
      throw new Error(`Consulta inesperada em ${table}`);
    });

    const result = await importLoads([load()], "texto", "remessa");

    expect(result).toMatchObject({ inserted: 0, linked: 0, bloqueadas: ["32"] });
    expect(result.warnings.join(" ")).toContain("BFAG - SPAL - CD BH / PAMPULHA");
    expect(from).not.toHaveBeenCalledWith("cargo_loads");
    expect(from).not.toHaveBeenCalledWith("cargo_products");
  });

  it("grava carga nova com o nome oficial do centro validado", async () => {
    rpc.mockResolvedValue({ data: false, error: null });
    const insert = vi.fn(() => ({
      select: () => ({ single: async () => ({ data: { id: "nova-carga" }, error: null }) }),
    }));
    from.mockImplementation((table: string) => {
      if (table === "products" || table === "clients") return directoryQueries();
      if (table === "cargo_loads") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({ is: async () => ({ data: [], error: null }) }),
            }),
          }),
          insert,
        };
      }
      if (table === "cargo_products") return { insert: async () => ({ error: null }) };
      if (table === "cargo_history") return { insert: async () => ({ error: null }) };
      throw new Error(`Consulta inesperada em ${table}`);
    });

    const result = await importLoads(
      [load({ destination_code: "BFAG", destination: "CD BH" })],
      "texto",
      "remessa",
    );

    expect(result).toMatchObject({ inserted: 1, linked: 0, bloqueadas: [] });
    expect(insert).toHaveBeenCalledWith(expect.objectContaining({
      destination_code: "BFAG",
      destination: "SPAL - CD BH / PAMPULHA",
    }));
  });

  it("vincula par válido divergente da agenda, avisa e usa o destino da Remessa", async () => {
    rpc.mockResolvedValue({ data: true, error: null });
    const update = vi.fn(() => ({ eq: async () => ({ error: null }) }));
    from.mockImplementation((table: string) => {
      if (table === "products" || table === "clients") return directoryQueries();
      if (table === "cargo_loads") {
        return {
          select: () => ({
            eq: () => ({
              eq: () => ({
                eq: () => ({
                  is: () => ({
                    maybeSingle: async () => ({
                      data: { id: "carga-agenda", destination_code: "BFGF", destination: "CD Embu - SP" },
                      error: null,
                    }),
                  }),
                }),
              }),
            }),
          }),
          update,
        };
      }
      if (table === "cargo_products") {
        return {
          select: () => ({ eq: async () => ({ data: [], error: null }) }),
          delete: () => ({ eq: async () => ({ error: null }) }),
          insert: async () => ({ error: null }),
        };
      }
      if (table === "cargo_history") return { insert: async () => ({ error: null }) };
      throw new Error(`Consulta inesperada em ${table}`);
    });

    const result = await importLoads(
      [load({ destination_code: "BFAG", destination: "CD BH" })],
      "texto",
      "remessa",
    );

    expect(result).toMatchObject({ inserted: 0, linked: 1, bloqueadas: [] });
    expect(result.warnings.join(" ")).toContain("difere da agenda");
    expect(update).toHaveBeenCalledWith(expect.objectContaining({
      destination_code: "BFAG",
      destination: "SPAL - CD BH / PAMPULHA",
      status: "pendente",
    }));
  });
});
