import { describe, expect, it } from "vitest";
import { MESSAGES, msg } from "@/lib/messages";

describe("dicionário de mensagens", () => {
  it("usa o texto editado no valor, mantendo a chave estável", () => {
    expect(msg("Carga")).toBe(MESSAGES["Carga"]);
  });

  it("substitui os dados variáveis sem alterar o modelo", () => {
    const key = "Carga {load_number}: o destino da Remessa ({imported}) difere da agenda ({scheduled}). Prevalece o destino validado da Remessa.";
    const resultado = msg(key, {
      load_number: "9742",
      imported: "BFAG - CD BH",
      scheduled: "BFGF - CD Embu",
    });

    expect(resultado).toBe(
      "Carga 9742: o destino da Remessa (BFAG - CD BH) difere da agenda (BFGF - CD Embu). Prevalece o destino validado da Remessa.",
    );
    expect(MESSAGES[key]).toContain("{load_number}");
  });

  it("mantém um marcador visível se o seu dado não for informado", () => {
    expect(msg("Carga {load_number}")).toBe("Carga {load_number}");
    expect(msg("Carga {load_number}", { load_number: null })).toBe("Carga {load_number}");
  });

  it("não possui textos vazios", () => {
    expect(Object.values(MESSAGES).every((texto) => texto.length > 0)).toBe(true);
  });
});
