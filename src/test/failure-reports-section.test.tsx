import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { FailureReportsSection } from "@/components/cargo/FailureReportsSection";

const report = {
  id: "11111111-1111-4111-8111-111111111111",
  user_id: "22222222-2222-4222-8222-222222222222",
  reporter: "Usuário Teste",
  route: "/faturamento",
  description: "A tela travou ao abrir a carga.",
  status: "aberta",
  created_at: "2027-01-02T12:00:00.000Z",
  resolved_at: null,
  responded_at: null,
  admin_response: null,
};

const fetchAllReports = vi.fn();
const resolveReport = vi.fn();
const deleteReport = vi.fn();
const replyToFailureReport = vi.fn();

vi.mock("@/lib/failure-reports", () => ({
  fetchAllReports: () => fetchAllReports(),
  resolveReport: (id: string) => resolveReport(id),
  deleteReport: (id: string) => deleteReport(id),
  fmtDate: (iso: string) => iso,
}));

vi.mock("@/lib/failure-reports.functions", () => ({
  replyToFailureReport: (input: unknown) => replyToFailureReport(input),
}));

function renderSection() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <FailureReportsSection />
    </QueryClientProvider>,
  );
}

async function openList() {
  renderSection();
  fireEvent.click(screen.getByRole("button", { name: /Ver relatos/ }));
  return screen.findByRole("button", { name: /Usuário Teste/ });
}

describe("cards de relatos de falha", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    fetchAllReports.mockResolvedValue([report]);
    resolveReport.mockResolvedValue(undefined);
    deleteReport.mockResolvedValue(undefined);
    replyToFailureReport.mockResolvedValue({ success: true });
  });

  it("card mostra só nome, data e tela; solicitação e botões ficam no modal", async () => {
    const card = await openList();

    expect(card).toHaveTextContent("Usuário Teste");
    expect(card).toHaveTextContent(report.created_at);
    expect(card).toHaveTextContent("/faturamento");
    expect(card).not.toHaveTextContent(report.description);
    expect(screen.queryByRole("button", { name: "Excluir" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Responder" })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Validado" })).not.toBeInTheDocument();

    fireEvent.click(card);

    expect(await screen.findByText(report.description)).toBeVisible();
    const excluir = screen.getByRole("button", { name: "Excluir" });
    const responder = screen.getByRole("button", { name: "Responder" });
    const validado = screen.getByRole("button", { name: "Validado" });
    expect(
      excluir.compareDocumentPosition(responder) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      responder.compareDocumentPosition(validado) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();

    fireEvent.click(validado);
    await waitFor(() => expect(resolveReport).toHaveBeenCalledWith(report.id));
  });

  it("ordena e colore pendente, respondida e validada", async () => {
    fetchAllReports.mockResolvedValue([
      {
        ...report,
        id: "33333333-3333-4333-8333-333333333333",
        reporter: "Validada",
        status: "resolvida",
        resolved_at: report.created_at,
      },
      {
        ...report,
        id: "44444444-4444-4444-8444-444444444444",
        reporter: "Respondida",
        responded_at: report.created_at,
        admin_response: "Já respondi.",
      },
      { ...report, reporter: "Pendente" },
    ]);

    renderSection();
    fireEvent.click(screen.getByRole("button", { name: /Ver relatos/ }));

    const pendente = await screen.findByRole("button", { name: /Pendente/ });
    const respondida = screen.getByRole("button", { name: /Respondida/ });
    const validada = screen.getByRole("button", { name: /Validada/ });

    expect(pendente).toHaveClass("bg-tone-corte");
    expect(respondida).toHaveClass("bg-tone-impressa");
    expect(validada).toHaveClass("bg-green-700");
    expect(
      pendente.compareDocumentPosition(respondida) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
    expect(
      respondida.compareDocumentPosition(validada) & Node.DOCUMENT_POSITION_FOLLOWING,
    ).toBeTruthy();
  });

  it("responde dentro do modal do relato", async () => {
    const card = await openList();
    fireEvent.click(card);
    fireEvent.click(await screen.findByRole("button", { name: "Responder" }));

    fireEvent.change(screen.getByPlaceholderText("Digite a resposta para o usuário…"), {
      target: { value: "Corrigido, pode testar de novo." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Enviar resposta" }));

    await waitFor(() =>
      expect(replyToFailureReport).toHaveBeenCalledWith({
        data: { id: report.id, message: "Corrigido, pode testar de novo." },
      }),
    );
  });

  it("exclui somente depois da confirmação", async () => {
    const card = await openList();
    fireEvent.click(card);
    fireEvent.click(await screen.findByRole("button", { name: "Excluir" }));

    expect(deleteReport).not.toHaveBeenCalled();
    const botoesExcluir = screen.getAllByRole("button", { name: "Excluir" });
    fireEvent.click(botoesExcluir[botoesExcluir.length - 1]!);

    await waitFor(() => expect(deleteReport).toHaveBeenCalledWith(report.id));
  });
});
