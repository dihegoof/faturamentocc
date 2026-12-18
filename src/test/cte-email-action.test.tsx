import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";

const { prepare, toastError } = vi.hoisted(() => ({ prepare: vi.fn(), toastError: vi.fn() }));
vi.mock("@/lib/cargo-email", () => ({ currentUserMailtoHref: prepare }));
vi.mock("sonner", () => ({ toast: { error: toastError, success: vi.fn() } }));
vi.mock("@/hooks/use-loads", () => ({ useUpdateLoad: () => vi.fn() }));
vi.mock("@/lib/email-groups-api", () => ({
  fetchEmailGroups: vi.fn().mockResolvedValue([
    { id: "torre", name: "Torre", kind: "fixed", receives_import: false },
    { id: "faturamento", name: "Faturamento", kind: "fixed", receives_import: false },
  ]),
  fetchEmailMembers: vi.fn().mockResolvedValue([
    { id: "1", group_id: "torre", email: "torre@example.com" },
    { id: "2", group_id: "faturamento", email: "dihego.felicio@kof.com" },
  ]),
}));

import { CteDialog } from "@/components/cargo/CteDialog";
import type { CargoLoad } from "@/lib/cargo";

const load: CargoLoad = {
  id: "teste", load_date: "2026-12-18", load_number: "32", origin: "B0AC",
  destination: "CD Embu - SP", destination_code: "BFGF", carrier: "Ritmo", plate: "GHE1B55",
  dt: "107038489", pallets: 26, invoice_numbers: "118255-2", product_order: null, pallet_order: null,
  status: "impressa", corte_reason: null, cte_requested_at: null, cte_received_at: null,
  wait_started_at: "2026-12-18T10:00:00Z", status_changed_at: "2026-12-18T10:00:00Z", finalized_at: null, source: "texto",
  created_at: "2026-12-18T10:00:00Z", has_exit: false,
};

function renderDialog() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(<QueryClientProvider client={client}><CteDialog loads={[load]} onClose={() => undefined} /></QueryClientProvider>);
}

describe("abertura do e-mail de CT-e", () => {
  beforeEach(() => {
    prepare.mockReset();
    toastError.mockReset();
    window.history.replaceState(null, "", "/");
  });

  it("resolve os grupos pelo preparador da conta atual antes de abrir", async () => {
    prepare.mockResolvedValue("#email-preparado");
    renderDialog();
    await screen.findByText("Torre", { exact: true });
    await screen.findByText("Faturamento", { exact: true });
    fireEvent.click(screen.getByRole("button", { name: /^Abrir no Outlook$/ }));
    await waitFor(() => expect(prepare).toHaveBeenCalledWith(
      ["torre@example.com"], ["dihego.felicio@kof.com"], expect.any(String), expect.any(String),
    ));
    await waitFor(() => expect(window.location.hash).toBe("#email-preparado"));
    expect(toastError).not.toHaveBeenCalled();
  });

  it("mostra a falha e não abre o e-mail sem identificar a conta", async () => {
    prepare.mockRejectedValue(new Error("Sessão expirada. Entre novamente."));
    renderDialog();
    fireEvent.click(screen.getByRole("button", { name: /^Abrir no Outlook$/ }));
    await waitFor(() => expect(toastError).toHaveBeenCalledWith("Sessão expirada. Entre novamente."));
    expect(window.location.hash).toBe("");
  });
});