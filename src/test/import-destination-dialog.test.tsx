import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, agendaRows, fetchClients, agendaSyncOn, importLoads, prepareMail, onOpenChange } = vi.hoisted(() => ({
  from: vi.fn(),
  agendaRows: [] as Record<string, string>[],
  fetchClients: vi.fn(),
  agendaSyncOn: vi.fn(),
  importLoads: vi.fn(),
  prepareMail: vi.fn(),
  onOpenChange: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("@/lib/cargo-api", () => ({
  fetchCatalog: vi.fn().mockResolvedValue([]),
  fetchClients,
  importLoads,
  agendaSyncOn,
}));
vi.mock("@/lib/email-groups-api", () => ({
  fetchEmailGroups: vi.fn().mockResolvedValue([
    { id: "fat", name: "Faturamento", kind: "fixed", receives_import: true },
    { id: "rem", name: "Remessa", kind: "fixed", receives_import: true },
    { id: "torre", name: "Torre", kind: "fixed", receives_import: true },
    { id: "1500", name: "1500", kind: "carrier", receives_import: false },
  ]),
  fetchEmailMembers: vi.fn().mockResolvedValue([
    { group_id: "fat", email: "faturamento@example.com" },
    { group_id: "rem", email: "remessa@example.com" },
    { group_id: "torre", email: "torre1@example.com" },
    { group_id: "torre", email: "torre2@example.com" },
    { group_id: "1500", email: "transportadora@example.com" },
  ]),
}));
vi.mock("@/lib/cargo-email", () => ({ currentUserMailtoHref: prepareMail }));

import { ImportTextDialog } from "@/components/cargo/ImportTextDialog";

const clients = [
  { center_code: "BFGF", name: "CD Embu - SP" },
  { center_code: "BFAG", name: "SPAL - CD BH / PAMPULHA" },
];

function line(center: string, destination: string, loadNumber = "32") {
  return `16/12/2026\t${loadNumber}\tB0AC\t${center}\t${destination}\t92527\tCRYSTAL 500ML SEM GÁS 12UN\t2.016\t12\tEGSC\tTZN6D62\t107050724`;
}

function renderDialog() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ImportTextDialog open onOpenChange={onOpenChange} />
    </QueryClientProvider>,
  );
  return queryClient;
}

async function analyze(value: string) {
  fireEvent.change(screen.getByPlaceholderText("Digite nesse campo..."), { target: { value } });
  fireEvent.click(screen.getByRole("button", { name: "Analisar" }));
}

describe("revisão de destino na importação", () => {
  beforeEach(() => {
    agendaRows.splice(0);
    fetchClients.mockResolvedValue(clients);
    agendaSyncOn.mockResolvedValue(true);
    importLoads.mockReset();
    prepareMail.mockReset();
    onOpenChange.mockReset();
    from.mockReset();
    from.mockImplementation(() => ({
      select: () => ({
        in: (field: string) => {
          const query = {
            eq: () => query,
            is: async () => ({ data: field === "dt" ? agendaRows : [], error: null }),
          };
          return query;
        },
      }),
    }));
  });

  it("mostra o centro correto e não libera a gravação do par divergente", async () => {
    renderDialog();
    await analyze(line("BFGF", "CD BH"));

    expect(await screen.findByText(/o centro BFGF pertence a "CD Embu - SP"/)).toBeVisible();
    expect(screen.getByText(/BFAG - SPAL - CD BH \/ PAMPULHA/)).toBeVisible();
    expect(screen.getByText("Importação bloqueada", { exact: true })).toBeVisible();
    expect(screen.getByRole("button", { name: "Gravar 0 carga(s)" })).toBeDisabled();
  });

  it("avisa divergência da agenda mas libera par centro e nome válido", async () => {
    agendaRows.push({
      load_date: "2026-12-16",
      load_number: "30",
      dt: "107050724",
      destination_code: "BFGF",
      destination: "CD Embu - SP",
    });
    renderDialog();
    await analyze(line("BFAG", "CD BH"));

    expect(await screen.findByText("Vinculada à agenda", { exact: true })).toBeVisible();
    expect(screen.getByText(/o destino da Remessa \(BFAG - CD BH\) difere da agenda/)).toBeVisible();
    expect(screen.getByRole("button", { name: "Gravar 1 carga(s)" })).toBeEnabled();
    expect(screen.queryByText("Importação bloqueada", { exact: true })).not.toBeInTheDocument();
  });

  it("puxa os dois e-mails da Torre marcada ao abrir a importação no Outlook", async () => {
    importLoads.mockResolvedValue({ inserted: 1, linked: 0, skipped: [], bloqueadas: [], warnings: [] });
    prepareMail.mockResolvedValue("#email-preparado");
    renderDialog();
    await analyze(line("BFGF", "CD Embu - SP"));
    fireEvent.click(await screen.findByRole("button", { name: "Gravar 1 carga(s)" }));

    await waitFor(() => expect(prepareMail).toHaveBeenCalledWith(
      ["faturamento@example.com", "torre1@example.com", "torre2@example.com"],
      ["remessa@example.com"],
      expect.any(String),
      expect.any(String),
    ));
  });

  it("conclui a importação salva mesmo quando não pode preparar o e-mail da conta", async () => {
    importLoads.mockResolvedValue({ inserted: 1, linked: 0, skipped: [], bloqueadas: [], warnings: [] });
    prepareMail.mockRejectedValue(new Error("Sessão expirada. Entre novamente."));
    const client = renderDialog();
    const invalidate = vi.spyOn(client, "invalidateQueries");
    await analyze(line("BFGF", "CD Embu - SP"));
    fireEvent.click(await screen.findByRole("button", { name: "Gravar 1 carga(s)" }));
    await waitFor(() => expect(prepareMail).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(onOpenChange).toHaveBeenCalledWith(false));
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ["loads"] });
    expect(screen.getByPlaceholderText("Digite nesse campo...")).toHaveValue("");
    expect(screen.queryByRole("button", { name: "Gravar 1 carga(s)" })).not.toBeInTheDocument();
  });

  it("prepara o e-mail com os dois SKUs juntos e outra carga em bloco separado", async () => {
    importLoads.mockResolvedValue({ inserted: 2, linked: 0, skipped: [], bloqueadas: [], warnings: [] });
    prepareMail.mockResolvedValue("#email-preparado");
    renderDialog();
    const first = line("BFGF", "CD Embu - SP", "11");
    const second = first.replace("92527", "92522");
    const third = line("BFGF", "CD Embu - SP", "21").replace("107050724", "107050725");
    await analyze([first, second, "", third].join("\n"));
    fireEvent.click(await screen.findByRole("button", { name: "Gravar 2 carga(s)" }));
    await waitFor(() => expect(prepareMail).toHaveBeenCalledWith(
      expect.any(Array), expect.any(Array), "Carregamento",
      `Segue dados para faturamento:\n\n${first}\u2028${second}\n\n${third}`,
    ));
  });
});
