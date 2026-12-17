import { beforeEach, describe, expect, it, vi } from "vitest";
import type { ParsedAgenda } from "@/lib/cargo";

const { from, rpc, summary } = vi.hoisted(() => ({ from: vi.fn(), rpc: vi.fn(), summary: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { from, rpc } }));
import { importAgenda } from "@/lib/cargo-api";

const load = (n: number): ParsedAgenda => ({
  load_date: "2026-12-17", load_number: String(n), dt: `test-${n}`,
  origin: "B0AC", destination: "CD BH", destination_code: "BFAG", pallets: 1,
  products: [{ code: "92527", description: "CRYSTAL", boxes: 168, pallets: 1 }], warnings: [],
});

beforeEach(() => {
  rpc.mockReset(); from.mockReset(); summary.mockReset();
  summary.mockResolvedValue({ error: null });
  from.mockImplementation((table: string) => {
    if (table !== "agenda_imports") throw new Error(`Unexpected individual query: ${table}`);
    return {
      insert: () => ({ select: () => ({ single: async () => ({ data: { id: "import-1" }, error: null }) }) }),
      update: (value: unknown) => ({ eq: () => summary(value) }),
    };
  });
  rpc.mockImplementation(async (_name, args: { p_loads: ParsedAgenda[] }) => ({
    data: { created_positions: args.p_loads.map((_, i) => i + 1), matched: 0 }, error: null,
  }));
});

describe("agenda em lotes sem chamadas individuais", () => {
  it("envia 48 cargas e seus produtos em uma chamada, com progresso confirmado", async () => {
    const progress = vi.fn();
    const loads = Array.from({ length: 48 }, (_, i) => load(i));
    const result = await importAgenda(loads, { onProgress: progress });
    expect(result).toMatchObject({ created: 48, matched: 0 });
    expect(rpc).toHaveBeenCalledExactlyOnceWith("import_agenda_batch", { p_import_id: "import-1", p_loads: loads });
    expect(from.mock.calls).toEqual([["agenda_imports"], ["agenda_imports"]]);
    expect(progress.mock.calls).toEqual([[0, 48], [48, 48]]);
  });

  it("limita o tamanho dos lotes e avança sem ultrapassar o total", async () => {
    const progress = vi.fn();
    await importAgenda(Array.from({ length: 121 }, (_, i) => load(i)), { onProgress: progress });
    expect(rpc.mock.calls.map((call) => call[1].p_loads.length)).toEqual([50, 50, 21]);
    expect(progress.mock.calls).toEqual([[0, 121], [50, 121], [100, 121], [121, 121]]);
  });

  it("ignora cargas sem DT e mantém avisos somente das cargas realmente criadas", async () => {
    const loads = [load(1), { ...load(2), dt: "" }, { ...load(3), warnings: ["aviso novo"] }, { ...load(4), warnings: ["aviso existente"] }];
    rpc.mockResolvedValue({ data: { created_positions: [2], matched: 2 }, error: null });
    const result = await importAgenda(loads);
    expect(result).toMatchObject({ created: 1, matched: 2 });
    expect(result.warnings).toEqual(["Carga 2: sem transporte, não importada", "Carga 3: aviso novo"]);
    expect(rpc.mock.calls[0]?.[1].p_loads.map((l: ParsedAgenda) => l.dt)).toEqual(["test-1", "test-3", "test-4"]);
    expect(summary).toHaveBeenCalledWith({ warnings: result.warnings });
  });

  it("não sinaliza conclusão nem tenta outros lotes quando uma gravação falha", async () => {
    const progress = vi.fn();
    rpc.mockResolvedValue({ data: null, error: new Error("produto inválido") });
    await expect(importAgenda(Array.from({ length: 60 }, (_, i) => load(i)), { onProgress: progress })).rejects.toThrow("produto inválido");
    expect(rpc).toHaveBeenCalledOnce();
    expect(progress.mock.calls).toEqual([[0, 60]]);
    expect(summary).not.toHaveBeenCalled();
  });

  it("propaga falha de atualização do resumo em vez de anunciar sucesso", async () => {
    summary.mockResolvedValue({ error: new Error("resumo indisponível") });
    await expect(importAgenda([load(1)])).rejects.toThrow("resumo indisponível");
  });
});