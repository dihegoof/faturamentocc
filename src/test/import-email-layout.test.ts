import { describe, expect, it } from "vitest";
import { buildImportEmail, mailtoHref, parseCargoText } from "@/lib/cargo";

const rows = [
  "21/12/2026\t21\tB0AC \tBFBA\tCD ABC \t92522\tCRYSTAL 500ML COM GÁS 12UN\t    4 368 \t26\tCarsten\tCCU8G57\t107068952",
  "19/12/2026\t11\tB0AC \tBFCA\tPonta Grossa \t92522\tCRYSTAL 500ML COM GÁS 12UN\t    2 352 \t14\tRitmo\tBCB9H76\t107064756",
  "19/12/2026\t11\tB0AC \tBFCA\tPonta Grossa \t92527\tCRYSTAL 500ML SEM GÁS 12UN\t    2 016 \t12\tRitmo\tBCB9H76\t107064756",
  "21/12/2026\t27\tB0AC \tBFBA\tCD ABC \t92521\tCRYSTAL 1,5L SEM GÁS 06UN\t    2 912 \t26\tCarsten\tENN9G87\t107068958",
  "21/12/2026\t32\tB0AC \tBFBC\tConcentradora Jundiai \t92581\tCRYSTAL 05L C/2 CP\t    2 912 \t26\tCarsten\tDKU6A87\t107068983",
];

describe("e-mail das cargas coladas na Remessa", () => {
  it("preserva as células coladas, junta SKUs por quebra suave e separa as quatro cargas", () => {
    const { loads } = parseCargoText(rows.join("\n\n"));
    expect(loads).toHaveLength(4);
    const email = buildImportEmail(loads);
    const clean = rows.map((row) => row.split("\t").map((cell) => cell.trim()).join(" | "));
    expect(email.body).toBe([
      "Segue dados para faturamento:", clean[0], `${clean[1]}\u2028${clean[2]}`, clean[3], clean[4],
    ].join("\n\n"));
    const href = mailtoHref(["destinatario@example.com"], [], email.subject, email.body);
    expect(new URLSearchParams(href.split("?")[1]).get("body")).toBe(email.body.replace(/\n/g, "\r\n"));
  });

  it("não troca os valores colados quando a apresentação recebe caixas recalculadas", () => {
    const { loads } = parseCargoText(rows[0]!);
    const load = loads[0]!;
    const email = buildImportEmail([{ ...load, products: load.products.map((p) => ({ ...p, boxes: 9999 })) }]);
    expect(email.body).toContain(" | 4 368 | 26 | ");
    expect(email.body).not.toContain("9.999");
  });

  it("completa linhas de continuação e não reutiliza um trecho incompleto da agenda", () => {
    const continuation = "\t\t\t\t\t92527\tCRYSTAL 500ML SEM GÁS 12UN\t2 016\t12\t\t\t";
    const { loads } = parseCargoText(`${rows[0]}\n${continuation}`);
    const load = loads[0]!;
    expect(load.products).toHaveLength(2);
    const body = buildImportEmail(loads).body;
    expect(body).toContain("\u202821/12/2026 | 21 | B0AC | BFBA | CD ABC | 92527");
    const agendaBody = buildImportEmail([{ ...load, products: [{
      ...load.products[0]!, raw_line: "21/12/2026 | 21 | B0AC | BFBA | CD ABC | 92522 | CRYSTAL",
    }] }]).body;
    expect(agendaBody).toContain(" | 4.368 | 26 | Carsten | CCU8G57 | 107068952");
    expect(agendaBody).not.toContain("\t");
  });
});