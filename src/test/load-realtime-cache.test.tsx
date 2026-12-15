import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { act, renderHook } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { applyLoadCacheEvent, useUpdateLoad } from "@/hooks/use-loads";
import type { CargoLoad } from "@/lib/cargo";

const updateMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { channel: vi.fn(), removeChannel: vi.fn() },
}));

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return { ...actual, updateLoad: updateMock };
});

const load: CargoLoad = {
  id: "carga-1",
  load_date: "2026-12-15",
  load_number: "45",
  origin: "B0AC",
  destination: "SPAL - CASCAVEL",
  destination_code: "BFBO",
  carrier: "Ritmo",
  plate: "GHE1B55",
  dt: "107038489",
  pallets: 26,
  invoice_numbers: "118255-2",
  product_order: "ORD-1",
  pallet_order: "PAL-1",
  status: "faturado",
  corte_reason: null,
  cte_requested_at: null,
  cte_received_at: null,
  wait_started_at: "2026-12-15T12:00:00Z",
  status_changed_at: "2026-12-15T12:00:00Z",
  finalized_at: null,
  source: "texto",
  created_at: "2026-12-15T12:00:00Z",
  has_exit: null,
  cargo_products: [{ code: "92536", description: "Produto teste", boxes: 150 }],
};

const loadsKey = ["loads", "range", "2026-11-16"];

beforeEach(() => {
  updateMock.mockClear();
  updateMock.mockResolvedValue(undefined);
});

describe("sincronização das cargas sem recarregar a lista", () => {
  it("aplica um UPDATE somente na carga alterada e preserva os produtos em cache", () => {
    const qc = new QueryClient();
    const other = { ...load, id: "carga-2", status: "pendente" };
    qc.setQueryData<CargoLoad[]>(loadsKey, [load, other]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");

    const realtimeRow: CargoLoad = { ...load, status: "impressa" };
    // O evento de cargo_loads não repete a relação de produtos carregada pela consulta.
    delete realtimeRow.cargo_products;
    const plateHistoryChanged = applyLoadCacheEvent(qc, "UPDATE", realtimeRow, {});

    const cached = qc.getQueryData<CargoLoad[]>(loadsKey);
    expect(cached?.find((item) => item.id === load.id)?.status).toBe("impressa");
    expect(cached?.find((item) => item.id === load.id)?.cargo_products).toEqual(load.cargo_products);
    expect(cached?.find((item) => item.id === other.id)?.status).toBe("pendente");
    expect(plateHistoryChanged).toBe(false);
    expect(invalidate).not.toHaveBeenCalled();
  });

  it("mantém a atualização otimista sem invalidar e baixar todas as cargas de novo", async () => {
    const qc = new QueryClient();
    qc.setQueryData<CargoLoad[]>(loadsKey, [load]);
    const invalidate = vi.spyOn(qc, "invalidateQueries");
    const wrapper = ({ children }: { children: ReactNode }) => (
      <QueryClientProvider client={qc}>{children}</QueryClientProvider>
    );
    const { result } = renderHook(() => useUpdateLoad(), { wrapper });

    await act(async () => {
      await result.current(
        load,
        { status: "finalizada", has_exit: true },
        "Finalizada | com saída",
        "faturamento",
      );
    });

    expect(qc.getQueryData<CargoLoad[]>(loadsKey)?.[0]?.status).toBe("finalizada");
    expect(qc.getQueryData<CargoLoad[]>(loadsKey)?.[0]?.has_exit).toBe(true);
    expect(updateMock).toHaveBeenCalledOnce();
    expect(invalidate).not.toHaveBeenCalled();
  });
});
