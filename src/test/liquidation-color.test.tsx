import { QueryClient, QueryClientProvider, useQuery } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LiquidationPending } from "@/components/cargo/LiquidationPending";
import { LoadTile } from "@/components/cargo/LoadTile";
import { confirmLiquidation } from "@/lib/cargo-api";
import type { CargoLoad } from "@/lib/cargo";

const confirmMock = vi.hoisted(() => vi.fn().mockResolvedValue(1));

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return {
    ...actual,
    confirmLiquidation: confirmMock,
    fetchLiquidationPendings: vi.fn().mockResolvedValue([
      {
        id: "exportacao-1",
        exported_by: "Administrador",
        exported_at: "2026-12-15T16:50:00Z",
        criteria_label: "Todos transportes pendentes de liquidação",
        loads_count: 1,
        file_name: "liquidacao_2026-12-15.csv",
        mine: true,
      },
    ]),
  };
});

const load: CargoLoad = {
  id: "carga-liquidada",
  load_date: "2026-12-15",
  load_number: "45",
  origin: "B0AC",
  destination: "SPAL - CASCAVEL",
  destination_code: "BFBO",
  carrier: "Ritmo",
  plate: "GHE1B55",
  dt: "107038489",
  pallets: 26,
  invoice_numbers: null,
  product_order: null,
  pallet_order: null,
  status: "finalizada",
  corte_reason: null,
  cte_requested_at: null,
  cte_received_at: null,
  wait_started_at: "2026-12-15T12:00:00Z",
  status_changed_at: "2026-12-15T12:00:00Z",
  finalized_at: "2026-12-15T14:00:00Z",
  source: "texto",
  created_at: "2026-12-15T12:00:00Z",
  has_exit: true,
  liquidation_export_id: "exportacao-1",
  liquidated_at: null,
};

function LiquidationCard() {
  const { data = [] } = useQuery<CargoLoad[]>({
    queryKey: ["loads", "range", "2026-12-15"],
    queryFn: () => Promise.resolve([load]),
    enabled: false,
  });
  const current = data.find((item) => item.id === load.id);
  if (!current) return null;
  return (
    <LoadTile
      load={current}
      profile="remessa"
      now={Date.now()}
      onOpen={() => {}}
      paletesAcima={null}
    />
  );
}

describe("cor dos cards após confirmar a liquidação", () => {
  it("marca somente as cargas do lote e mostra a cor liquidada sem esperar nova leitura", async () => {
    const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const otherLoad: CargoLoad = {
      ...load,
      id: "carga-de-outro-lote",
      liquidation_export_id: "exportacao-2",
    };
    const loadsKey = ["loads", "range", "2026-12-15"];
    queryClient.setQueryData(loadsKey, [load, otherLoad]);

    render(
      <QueryClientProvider client={queryClient}>
        <LiquidationPending user="Administrador" />
        <LiquidationCard />
      </QueryClientProvider>,
    );

    const card = screen.getByRole("button", { name: /GHE1B55/ });
    expect(card).toHaveClass("bg-green-700");
    const confirmButton = await screen.findByRole("button", { name: "Confirmar liquidação" });
    fireEvent.click(confirmButton);

    await waitFor(() => expect(card).toHaveClass("bg-orange-200"));
    expect(card).toHaveTextContent("Liquidada");
    expect(confirmMock).toHaveBeenCalledWith("exportacao-1", "Administrador");

    const cached = queryClient.getQueryData<CargoLoad[]>(loadsKey);
    expect(cached?.find((item) => item.id === load.id)?.liquidated_at).toEqual(expect.any(String));
    expect(cached?.find((item) => item.id === otherLoad.id)?.liquidated_at).toBeNull();
  });
});
