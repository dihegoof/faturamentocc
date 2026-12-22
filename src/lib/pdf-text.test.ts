import { describe, expect, it, vi } from "vitest";
const getTextContent = vi.hoisted(() => vi.fn());
vi.mock("pdfjs-dist", () => ({
  GlobalWorkerOptions: {},
  getDocument: () => ({ promise: Promise.resolve({ numPages: 1, getPage: async () => ({ getTextContent }) }) }),
}));
vi.mock("pdfjs-dist/build/pdf.worker.min.mjs?url", () => ({ default: "worker-test" }));
import { extractPdfText } from "./pdf-text";

describe("linhas do PDF para devolução", () => {
  it("preserva a separação entre natureza, produtos e dados adicionais", async () => {
    getTextContent.mockResolvedValue({ items: [
      { str: "NATUREZA DA OPERAÇÃO", transform: [1, 0, 0, 1, 0, 100], hasEOL: true },
      { str: "DEVOLUÇÃO", transform: [1, 0, 0, 1, 0, 90], hasEOL: true },
      { str: "CRYSTAL COPO MB 48X310ML", transform: [1, 0, 0, 1, 0, 80], hasEOL: false },
      { str: "CX 150,0000", transform: [1, 0, 0, 1, 100, 80], hasEOL: true },
      { str: "DADOS ADICIONAIS", transform: [1, 0, 0, 1, 0, 70], hasEOL: true },
    ] });
    const file = { name: "nota.pdf", type: "application/pdf", arrayBuffer: async () => new ArrayBuffer(0) } as File;
    expect(await extractPdfText(file)).toBe("NATUREZA DA OPERAÇÃO\nDEVOLUÇÃO\nCRYSTAL COPO MB 48X310ML CX 150,0000\nDADOS ADICIONAIS");
  });
  it("separa linhas pela posição quando o PDF não marca fim de linha", async () => {
    getTextContent.mockResolvedValue({ items: [
      { str: "CRYSTAL 500ML", transform: [1, 0, 0, 1, 0, 80] },
      { str: "SEM GAS", transform: [1, 0, 0, 1, 100, 80] },
      { str: "CX 168,0000", transform: [1, 0, 0, 1, 0, 70] },
    ] });
    const file = { name: "nota.pdf", type: "application/pdf", arrayBuffer: async () => new ArrayBuffer(0) } as File;
    expect(await extractPdfText(file)).toBe("CRYSTAL 500ML SEM GAS\nCX 168,0000");
  });
});
