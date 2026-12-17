import { fireEvent, render, screen, waitFor, cleanup } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { LoginPage } from "@/components/auth/LoginPage";

const mocks = vi.hoisted(() => ({ navigate: vi.fn(), signIn: vi.fn(), getCurrentUser: vi.fn() }));
vi.mock("@tanstack/react-router", () => ({ useNavigate: () => mocks.navigate }));
vi.mock("@/lib/auth", () => ({
  signIn: mocks.signIn,
  getCurrentUser: mocks.getCurrentUser,
  homeFor: (profile: string) => profile === "remessa" ? "/remessa" : "/faturamento",
}));
vi.mock("@/integrations/supabase/client", () => ({
  supabase: { rpc: vi.fn().mockResolvedValue({ data: true }), auth: {} },
}));

describe("Tela compartilhada de login", () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mocks.getCurrentUser.mockResolvedValue(null);
    mocks.navigate.mockResolvedValue(undefined);
  });
  afterEach(cleanup);

  it.each(["faturamento", "remessa"])("navega para %s após autenticar", async (profile) => {
    mocks.signIn.mockResolvedValue({ profile });
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-teste" } });
    fireEvent.click(screen.getByRole("button", { name: /^Entrar$/ }));
    await waitFor(() => expect(mocks.navigate).toHaveBeenCalledWith({ to: `/${profile}`, replace: true }));
    expect(mocks.signIn).toHaveBeenCalledWith("teste@example.com", "senha-teste");
  });

  it("exibe a falha e libera nova tentativa sem navegar", async () => {
    mocks.signIn.mockRejectedValue(new Error("E-mail ou senha inválidos."));
    render(<LoginPage />);
    fireEvent.change(screen.getByLabelText("E-mail"), { target: { value: "teste@example.com" } });
    fireEvent.change(screen.getByLabelText("Senha"), { target: { value: "senha-teste" } });
    fireEvent.click(screen.getByRole("button", { name: /^Entrar$/ }));
    expect(await screen.findByRole("alert")).toHaveTextContent("E-mail ou senha inválidos.");
    expect(screen.getByRole("button", { name: /^Entrar$/ })).toBeEnabled();
    expect(mocks.navigate).not.toHaveBeenCalled();
  });
});