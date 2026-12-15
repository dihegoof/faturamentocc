import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { buildLoadPatch } from "@/lib/cargo-api";
import { LoadTile } from "@/components/cargo/LoadTile";
import { LoadModal } from "@/components/cargo/LoadModal";
import type { CargoLoad } from "@/lib/cargo";

const updateMock = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));
vi.mock("@/hooks/use-loads", () => ({ useUpdateLoad: () => updateMock }));
beforeEach(() => updateMock.mockClear());

vi.mock("@/lib/cargo-api", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/cargo-api")>();
  return {
    ...actual,
    fetchPlateHistory: vi.fn().mockResolvedValue([]),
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

    expect(screen.queryByText("Correção Carga 33")).not.toBeInTheDocument();
    expect(screen.queryByText("Dados anteriores à troca do transporte")).not.toBeInTheDocument();
    expect(screen.getByText("107034190")).toBeInTheDocument();
    expect(screen.queryByText("Transporte atual: 107038489")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Voltar aos dados atuais" })).not.toBeInTheDocument();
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

    fireEvent.click(screen.getAllByRole("button", { name: "Ver dados atuais da carga" })[0]!);

    expect(screen.getByRole("button", { name: "Carta de correção - DT" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Faturada" })).not.toBeDisabled();
  });
});


describe("notas com série e histórico da placa", () => {
  it("adiciona NF sem série e mantém a série explícita ao colar", async () => {
    renderModal("faturamento");
    const input = screen.getByRole("textbox", { name: "Notas fiscais" });
    fireEvent.change(input, { target: { value: "118256" } });
    fireEvent.keyDown(input, { key: "Enter" });
    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(
      load, { invoice_numbers: "118255-2, 118256-2" }, "Notas atualizada", "faturamento", "118255-2, 118256-2",
    ));
    fireEvent.paste(input, { clipboardData: { getData: () => "118257-11" } });
    await waitFor(() => expect(updateMock).toHaveBeenCalledWith(
      load, { invoice_numbers: "118255-2, 118257-11" }, "Notas atualizada", "faturamento", "118255-2, 118257-11",
    ));
  });
  it("copia NF legada com série 2 sem alterar o cadastro", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", { configurable: true, value: { writeText } });
    renderModal("faturamento");
    fireEvent.click(screen.getByTitle("Copiar Notas fiscais"));
    expect(writeText).toHaveBeenCalledWith("118255-2");
    expect(updateMock).not.toHaveBeenCalled();
  });
  it("abre o histórico da placa pelo baú", async () => {
    renderModal("faturamento");
    fireEvent.click(screen.getByRole("button", { name: "Ver histórico de paletes da placa" }));
    expect(screen.getByRole("heading", { name: "Histórico de paletes" })).toBeInTheDocument();
    expect(await screen.findByText("Sem cargas anteriores para esta placa.")).toBeInTheDocument();
  });
});


it("salva a série padrão também no patch enviado ao banco", () => {
  expect(buildLoadPatch(load, { invoice_numbers: "118255, 118256-11" }).invoice_numbers)
    .toBe("118255-2, 118256-11");
});
it("mostra o aviso de excesso no card", () => {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={queryClient}>
    <LoadTile load={{ ...load, pallets: 30 }} profile="remessa" now={Date.now()} onOpen={() => {}} paletesAcima={26} />
  </QueryClientProvider>);
  expect(screen.getByRole("img", { name: "Atenção: excede o histórico de 26 paletes da placa" })).toBeInTheDocument();
});
