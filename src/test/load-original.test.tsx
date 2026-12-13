import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { LoadModal } from "@/components/cargo/LoadModal";
import type { CargoLoad } from "@/lib/cargo";

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return {
    ...actual,
    fetchCatalog: vi.fn().mockResolvedValue([]),
    fetchClientByCenter: vi.fn().mockResolvedValue(null),
    fetchLoadDetail: vi.fn().mockResolvedValue({ products: [], history: [] }),
  };
});

const load: CargoLoad = {
  id: "carga-33",
  load_date: "2026-12-11",
  load_number: "33",
  origin: "B0AC",
  destination: "Pelotas",
  destination_code: "BFEC",
  carrier: "Ritmo",
  plate: "NWC5D36",
  dt: "107038489",
  dt_original: "107034190",
  plate_original: null,
  pallets: 20,
  invoice_numbers: "118255",
  product_order: "ORD-1",
  pallet_order: "PAL-1",
  status: "faturado",
  corte_reason: null,
  cte_requested_at: null,
  cte_received_at: null,
  wait_started_at: "2026-12-11T12:00:00Z",
  status_changed_at: "2026-12-11T12:00:00Z",
  finalized_at: null,
  source: "texto",
  created_at: "2026-12-11T12:00:00Z",
  observation: "Conferir troca",
};

const renderModal = (profile: "remessa" | "faturamento") => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <LoadModal load={load} onClose={() => {}} profile={profile} />
    </QueryClientProvider>,
  );
};

describe("verso da carga após troca de DT", () => {
  it("abre os dados antigos somente leitura e retorna aos dados atuais", () => {
    renderModal("remessa");

    fireEvent.click(
      screen.getByRole("button", { name: "Ver dados anteriores à troca do transporte" }),
    );

    expect(screen.getByText("Correção Carga 33")).toBeInTheDocument();
    expect(screen.getByText("Dados anteriores à troca do transporte")).toBeInTheDocument();
    expect(screen.getByText("107034190")).toBeInTheDocument();
    expect(screen.getByText("Transporte atual: 107038489")).toBeInTheDocument();
    expect(screen.getByText(/consulta somente leitura/i)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();

    fireEvent.click(screen.getAllByRole("button", { name: "Ver dados atuais da carga" })[0]!);

    expect(screen.queryByText("Correção Carga 33")).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Ver dados anteriores à troca do transporte" }),
    ).toBeInTheDocument();
  });
});

describe("troca entre DT antigo e atual", () => {
  it("troca os valores de posição e mantém o olho para alternar nos dois sentidos", () => {
    renderModal("faturamento");

    const transporteAtual = screen.getByText("Transporte").parentElement;
    expect(transporteAtual?.textContent).toMatch(/107034190.*107038489/);

    fireEvent.click(
      screen.getAllByRole("button", { name: "Ver dados anteriores à troca do transporte" })[0]!,
    );

    const transporteAntigo = screen.getByText("Transporte").parentElement;
    expect(transporteAntigo?.textContent).toMatch(/107038489.*107034190/);
    expect(screen.getAllByRole("button", { name: "Ver dados atuais da carga" })).toHaveLength(2);

    fireEvent.click(screen.getAllByRole("button", { name: "Ver dados atuais da carga" })[0]!);

    expect(screen.getByText("Transporte").parentElement?.textContent).toMatch(
      /107034190.*107038489/,
    );
  });
});

describe("verso da carga no Faturamento", () => {
  it("mostra os mesmos campos do card normal, sem permitir edição", () => {
    renderModal("faturamento");

    // nos dados atuais dá para corrigir o transporte
    expect(screen.getByRole("button", { name: "Carta de correção - DT" })).toBeInTheDocument();

    fireEvent.click(
      screen.getAllByRole("button", { name: "Ver dados anteriores à troca do transporte" })[0]!,
    );

    // os mesmos campos do card normal continuam aparecendo
    expect(screen.getByText("Produtos")).toBeInTheDocument();
    expect(screen.getByText("Pallets")).toBeInTheDocument();
    expect(screen.getByText("Transportadora")).toBeInTheDocument();
    expect(screen.getByText("Ordem produto")).toBeInTheDocument();

    // nada disso é editável no verso
    expect(screen.queryByRole("button", { name: "Carta de correção - DT" })).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Carta de correção - Placa" }),
    ).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Remover ORD-1" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Faturada" })).toBeDisabled();

    fireEvent.click(screen.getAllByRole("button", { name: "Voltar aos dados atuais" })[0]!);

    expect(screen.getByRole("button", { name: "Carta de correção - DT" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Faturada" })).not.toBeDisabled();
  });
});
