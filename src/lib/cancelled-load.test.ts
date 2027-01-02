import { createElement, type ComponentProps, type ReactNode } from "react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { LoadModal } from "@/components/cargo/LoadModal";
import type { CargoLoad } from "@/lib/cargo";

const { updateLoad } = vi.hoisted(() => ({ updateLoad: vi.fn().mockResolvedValue(undefined) }));

vi.mock("@/hooks/use-loads", () => ({
  useUpdateLoad: () => updateLoad,
}));

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return {
    ...actual,
    fetchCatalog: vi.fn().mockResolvedValue([]),
    fetchClientForLoad: vi.fn().mockResolvedValue(null),
    fetchLoadDetail: vi.fn().mockResolvedValue({ products: [], history: [] }),
  };
});

const baseLoad: CargoLoad = {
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
  status: "corte",
  corte_reason: "Carga com erro",
  cte_requested_at: null,
  cte_received_at: null,
  wait_started_at: "2026-12-15T12:00:00Z",
  status_changed_at: "2026-12-15T12:00:00Z",
  finalized_at: null,
  source: "texto",
  created_at: "2026-12-15T12:00:00Z",
  has_exit: null,
};

function withQuery(children: ReactNode) {
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return createElement(QueryClientProvider, { client: qc }, children);
}

function renderLoadModal(props: ComponentProps<typeof LoadModal>) {
  return render(withQuery(createElement(LoadModal, props)));
}

describe("carga cancelada definitivamente", () => {
  beforeEach(() => updateLoad.mockClear());

  it("usuário do Faturamento cancela pelo motivo pré-definido dentro de Erro, com confirmação", () => {
    renderLoadModal({ load: baseLoad, onClose: () => {}, profile: "faturamento" });

    fireEvent.click(screen.getByRole("button", { name: /^Erro$/ }));
    fireEvent.click(screen.getByRole("button", { name: "Carga cancelada definitivamente" }));
    expect(updateLoad).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelamento definitivo" }));
    expect(updateLoad).toHaveBeenCalledWith(
      expect.anything(),
      {
        status: "cancelada",
        corte_reason: "Carga cancelada definitivamente",
        has_exit: null,
      },
      expect.any(String),
      "faturamento",
      "Carga cancelada definitivamente",
    );
  });

  it("usuário da Remessa não vê o cancelamento definitivo", () => {
    renderLoadModal({ load: baseLoad, onClose: () => {}, profile: "remessa" });

    expect(screen.queryByRole("button", { name: /^Erro$/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Carga cancelada definitivamente" }))
      .not.toBeInTheDocument();
  });

  it("Faturamento cancela carga aguardando Remessa pelo caderninho sem liberar outras edições", () => {
    const awaiting: CargoLoad = {
      ...baseLoad,
      status: "pendente_remessa",
      corte_reason: null,
      carrier: null,
      plate: null,
      product_order: null,
      pallet_order: null,
      invoice_numbers: null,
    };
    renderLoadModal({
      load: awaiting,
      onClose: () => {},
      profile: "faturamento",
      readOnly: true,
      canCancel: true,
    });

    expect(screen.getByRole("button", { name: "Faturada" })).toBeDisabled();
    expect(screen.queryByRole("button", { name: "Observação" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /^Erro$/ }));
    expect(screen.queryByRole("button", { name: "Corte" })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Carga cancelada definitivamente" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirmar cancelamento definitivo" }));

    expect(updateLoad).toHaveBeenCalledWith(
      expect.anything(),
      expect.objectContaining({ status: "cancelada" }),
      expect.any(String),
      "faturamento",
      "Carga cancelada definitivamente",
    );
  });

  it("carga cancelada abre só para consulta", () => {
    renderLoadModal({
      load: {
        ...baseLoad,
        status: "cancelada",
        corte_reason: "Carga cancelada definitivamente",
      },
      onClose: () => {},
      profile: "faturamento",
    });

    expect(screen.getByText("Carga cancelada definitivamente")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Ações" })).toBeEnabled();
    expect(screen.queryByRole("button", { name: "Faturada" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Erro" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Observação" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
    expect(screen.queryByRole("textbox", { name: "Notas fiscais" })).not.toBeInTheDocument();
  });
});