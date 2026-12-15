import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadModal } from "@/components/cargo/LoadModal";
import type { CargoLoad } from "@/lib/cargo";

const clientQuery = vi.hoisted(() => {
  const maybeSingle = vi.fn();
  const limit = vi.fn(() => ({ maybeSingle }));
  const eq = vi.fn(() => ({ limit }));
  const select = vi.fn(() => ({ eq }));
  return { select, eq, limit, maybeSingle };
});

vi.mock("@/integrations/supabase/client", () => ({
  supabase: { from: vi.fn(() => clientQuery) },
}));

vi.mock("@/hooks/use-loads", () => ({
  useUpdateLoad: () => vi.fn().mockResolvedValue(undefined),
}));

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return {
    ...actual,
    fetchPlateHistory: vi.fn().mockResolvedValue([]),
    fetchCatalog: vi.fn().mockResolvedValue([]),
    fetchLoadDetail: vi.fn().mockResolvedValue({ products: [], history: [] }),
  };
});

const franchiseLoad: CargoLoad = {
  id: "carga-franquia",
  load_date: "2026-12-15",
  load_number: "88",
  origin: "B0AC",
  destination: "SOROCABA REFRESCOS - FOB",
  destination_code: null,
  carrier: "Ritmo",
  plate: "GHE1B55",
  dt: null,
  pallets: 10,
  invoice_numbers: null,
  product_order: null,
  pallet_order: null,
  status: "pendente",
  corte_reason: null,
  cte_requested_at: null,
  cte_received_at: null,
  wait_started_at: "2026-12-15T12:00:00Z",
  status_changed_at: "2026-12-15T12:00:00Z",
  finalized_at: null,
  source: "MB",
  created_at: "2026-12-15T12:00:00Z",
};

describe("código do cliente na carga de franquia", () => {
  it("busca pelo nome do destino quando o cliente não tem sigla de centro", async () => {
    clientQuery.maybeSingle.mockResolvedValue({
      data: {
        id: "sorocaba-refrescos",
        center_code: null,
        name: "SOROCABA REFRESCOS - FOB",
        cnpj: null,
        customer_code: "7120198731",
        itinerary: null,
        pallet_type: null,
        notes: null,
        created_at: "2026-12-15T12:00:00Z",
      },
      error: null,
    });
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <QueryClientProvider client={queryClient}>
        <LoadModal load={franchiseLoad} onClose={() => {}} profile="faturamento" />
      </QueryClientProvider>,
    );

    expect(await screen.findByText("7120198731")).toBeInTheDocument();
    expect(clientQuery.eq).toHaveBeenCalledWith("name", "SOROCABA REFRESCOS - FOB");
  });
});
