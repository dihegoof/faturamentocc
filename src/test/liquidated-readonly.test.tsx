import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadModal } from "@/components/cargo/LoadModal";
import { LoadTile } from "@/components/cargo/LoadTile";
import type { CargoLoad } from "@/lib/cargo";
import { MESSAGES } from "@/lib/messages";

const { updateLoad } = vi.hoisted(() => ({ updateLoad: vi.fn().mockResolvedValue(undefined) }));

vi.mock("@/hooks/use-loads", () => ({
  useUpdateLoad: () => updateLoad,
}));

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return {
    ...actual,
    fetchPlateHistory: vi.fn().mockResolvedValue([]),
    fetchCatalog: vi.fn().mockResolvedValue([]),
    fetchClientForLoad: vi.fn().mockResolvedValue(null),
    fetchLoadDetail: vi.fn().mockResolvedValue({ products: [], history: [] }),
  };
});

const liquidatedLoad: CargoLoad = {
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
  invoice_numbers: "118255-2",
  product_order: "ORD-1",
  pallet_order: "PAL-1",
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
  liquidated_at: "2026-12-15T16:00:00Z",
  liquidated_by: "Administrador",
};

function withQuery(children: React.ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return <QueryClientProvider client={qc}>{children}</QueryClientProvider>;
}

describe("carga liquidada somente para consulta", () => {
  it("usa o rótulo editado sem mudar o motivo de erro gravado", () => {
    const dictionary = MESSAGES as Record<string, string>;
    const original = dictionary["Corte"]!;
    dictionary["Corte"] = "Produto indisponível";
    updateLoad.mockClear();
    try {
      render(withQuery(
        <LoadModal
          load={{ ...liquidatedLoad, liquidated_at: null, status: "faturado" }}
          onClose={() => {}}
          profile="faturamento"
        />,
      ));
      fireEvent.click(screen.getByRole("button", { name: /^Erro$/ }));
      fireEvent.click(screen.getByRole("button", { name: /^Produto indisponível$/ }));
      expect(updateLoad).toHaveBeenCalledWith(
        expect.anything(),
        { status: "corte", corte_reason: "Corte" },
        expect.any(String),
        "faturamento",
        "Corte",
      );
    } finally {
      dictionary["Corte"] = original;
    }
  });

  it("usa o mesmo texto editado nos dois indicadores de liquidação", () => {
    const dictionary = MESSAGES as Record<string, string>;
    const original = dictionary["Liquidada"]!;
    dictionary["Liquidada"] = "Liquidação concluída";
    try {
      render(withQuery(
        <LoadTile load={liquidatedLoad} profile="faturamento" now={Date.now()} onOpen={() => {}} paletesAcima={null} />,
      ));
      expect(screen.getAllByText(/Liquidação concluída/)).toHaveLength(2);
      expect(screen.queryByText("Liquidada")).not.toBeInTheDocument();
    } finally {
      dictionary["Liquidada"] = original;
    }
  });

  it("abre o modal ao clicar no card liquidado", () => {
    const onOpen = vi.fn();
    render(withQuery(
      <LoadTile
        load={liquidatedLoad}
        profile="faturamento"
        now={Date.now()}
        onOpen={onOpen}
        paletesAcima={null}
      />,
    ));

    fireEvent.click(screen.getByRole("button", { name: /GHE1B55/ }));
    expect(onOpen).toHaveBeenCalledOnce();
  });

  it("mantém os campos, histórico e cópias, mas remove todas as ações de edição", () => {
    render(withQuery(
      <LoadModal load={liquidatedLoad} onClose={() => {}} profile="faturamento" />,
    ));

    expect(screen.getByText("Produtos")).toBeInTheDocument();
    expect(screen.getByText("Ordem produto")).toBeInTheDocument();
    expect(screen.getByText("Notas fiscais")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ações" })).toBeEnabled();
    expect(screen.getByTitle("Copiar Notas fiscais")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Finalizada" })).toBeDisabled();

    expect(screen.queryByRole("button", { name: "Carta de correção - Placa" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Carta de correção - DT" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remover ORD-1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Notas fiscais" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Observação" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "CT-e" })).not.toBeInTheDocument();
  });
});
