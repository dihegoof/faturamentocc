import { beforeEach, describe, expect, it, vi } from "vitest";

const { getUser } = vi.hoisted(() => ({ getUser: vi.fn() }));
vi.mock("@/integrations/supabase/client", () => ({ supabase: { auth: { getUser } } }));

import { currentUserMailtoHref } from "@/lib/cargo-email";
import { mailtoHref } from "@/lib/cargo";
import { emailChip, importRecipients, resolveRecipients } from "@/lib/recipients";

function recipients(href: string) {
  const [address = "", query = ""] = href.slice("mailto:".length).split("?");
  const params = new URLSearchParams(query);
  return { to: decodeURIComponent(address), cc: params.get("cc"), params };
}

describe("destinatários da importação da Remessa", () => {
  it("inclui os dois e-mails da Torre e todo grupo marcado, sem incluir grupo desmarcado", () => {
    const result = importRecipients([
      { id: "fat", name: "Faturamento", kind: "fixed", receives_import: true },
      { id: "rem", name: "Remessa", kind: "fixed", receives_import: true },
      { id: "torre", name: "Torre", kind: "fixed", receives_import: true },
      { id: "1500", name: "1500", kind: "carrier", receives_import: false },
    ], [
      { id: "1", group_id: "fat", email: "faturamento@example.com" },
      { id: "2", group_id: "rem", email: "remessa@example.com" },
      { id: "3", group_id: "torre", email: "torre1@example.com" },
      { id: "4", group_id: "torre", email: "torre2@example.com" },
      { id: "5", group_id: "1500", email: "transportadora@example.com" },
    ]);

    expect(result.to).toEqual(["faturamento@example.com", "torre1@example.com", "torre2@example.com"]);
    expect(result.cc).toEqual(["remessa@example.com"]);
  });
});

describe("e-mails de cargas sem cópia para a conta logada", () => {
  beforeEach(() => {
    getUser.mockReset();
    getUser.mockResolvedValue({ data: { user: { email: "dihego.felicio@kof.com" } }, error: null });
  });

  it("remove o remetente de Para e Cc ignorando espaços e maiúsculas", async () => {
    const href = await currentUserMailtoHref(
      [" DIHEGO.FELICIO@KOF.COM ", "faturamento@example.com"],
      ["dihego.felicio@kof.com", "remessa@example.com"], "Importação", "Carga 32",
    );
    expect(recipients(href).to).toBe("faturamento@example.com");
    expect(recipients(href).cc).toBe("remessa@example.com");
  });

  it("preserva os grupos e remove também o remetente incluído como e-mail avulso", async () => {
    const members = [
      { id: "1", group_id: "remessa", email: "dihego.felicio@kof.com" },
      { id: "2", group_id: "remessa", email: "outro@example.com" },
    ];
    const savedMembers = structuredClone(members);
    const to = resolveRecipients([
      { kind: "group", key: "g:remessa", label: "Remessa", groupId: "remessa" },
      emailChip("dihego.felicio@kof.com"),
    ], members);
    const savedTo = [...to];
    expect(recipients(await currentUserMailtoHref(to, [], "CT-e", "Texto")).to).toBe("outro@example.com");
    expect(members).toEqual(savedMembers);
    expect(to).toEqual(savedTo);
  });

  it("mantém assunto e corpo e permite Para vazio quando resta apenas Cc", async () => {
    const result = recipients(await currentUserMailtoHref(
      ["dihego.felicio@kof.com"], ["torre@example.com"], "Troca de DT", "Linha 1\n\nLinha 2",
    ));
    expect(result.to).toBe("");
    expect(result.cc).toBe("torre@example.com");
    expect(result.params.get("subject")).toBe("Troca de DT");
    expect(result.params.get("body")).toBe("Linha 1\r\n\r\nLinha 2");
  });

  it("não reinsere o remetente quando todos os destinatários são ele", async () => {
    const result = recipients(await currentUserMailtoHref(
      ["dihego.felicio@kof.com"], ["DIHEGO.FELICIO@KOF.COM"], "Franquia", "Texto",
    ));
    expect(result.to).toBe("");
    expect(result.cc).toBeNull();
  });

  it("consulta a conta atual em cada ação, sem reutilizar a conta anterior", async () => {
    expect(recipients(await currentUserMailtoHref(["dihego.felicio@kof.com", "outro@example.com"], [], "A", "B")).to)
      .toBe("outro@example.com");
    getUser.mockResolvedValue({ data: { user: { email: "outro@example.com" } }, error: null });
    expect(recipients(await currentUserMailtoHref(["dihego.felicio@kof.com", "outro@example.com"], [], "A", "B")).to)
      .toBe("dihego.felicio@kof.com");
    expect(getUser).toHaveBeenCalledTimes(2);
  });

  it("não prepara o e-mail se não consegue identificar a conta logada", async () => {
    getUser.mockResolvedValue({ data: { user: null }, error: null });
    await expect(currentUserMailtoHref(["a@example.com"], [], "A", "B")).rejects.toThrow("Sessão expirada");
    getUser.mockResolvedValue({ data: { user: { email: "dihego.felicio@kof.com" } }, error: new Error("offline") });
    await expect(currentUserMailtoHref(["a@example.com"], [], "A", "B")).rejects.toThrow("Sessão expirada");
  });

  it("mantém o comportamento original de mailtoHref sem remetente informado", () => {
    const result = recipients(mailtoHref(["a@example.com"], ["b@example.com"], "A", "B"));
    expect(result.to).toBe("a@example.com");
    expect(result.cc).toBe("b@example.com");
  });
});