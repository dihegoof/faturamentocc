import { fireEvent, render, screen } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { from, agendaRows, fetchClients, agendaSyncOn } = vi.hoisted(() => ({
  from: vi.fn(),
  agendaRows: [] as Record<string, string>[],
  fetchClients: vi.fn(),
  agendaSyncOn: vi.fn(),
}));

vi.mock("@/integrations/supabase/client", () => ({ supabase: { from } }));
vi.mock("@/lib/cargo-api", () => ({
  fetchCatalog: vi.fn().mockResolvedValue([]),
  fetchClients,
  importLoads: vi.fn(),
  agendaSyncOn,
}));
vi.mock("@/lib/email-groups-api", () => ({
  fetchEmailGroups: vi.fn().mockResolvedValue([]),
  fetchEmailMembers: vi.fn().mockResolvedValue([]),
}));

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
      <ImportTextDialog open onOpenChange={() => undefined} />
    </QueryClientProvider>,
  );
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
});
