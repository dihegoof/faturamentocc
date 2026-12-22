import * as pdfjs from "pdfjs-dist";
import pdfWorker from "pdfjs-dist/build/pdf.worker.min.mjs?url";
import { msg } from "@/lib/messages";


pdfjs.GlobalWorkerOptions.workerSrc = pdfWorker;

export async function extractPdfText(file: File): Promise<string> {
  const isPdf =
    file.type === "application/pdf" ||
    file.name.toLowerCase().endsWith(".pdf");

  if (!isPdf) {
    throw new Error(msg("Selecione um arquivo PDF."));
  }

  const document = await pdfjs.getDocument({
    data: await file.arrayBuffer(),
  }).promise;

  const pages: string[] = [];

  for (let pageNumber = 1; pageNumber <= document.numPages; pageNumber++) {
    const page = await document.getPage(pageNumber);
    const content = await page.getTextContent();

    // Preservar as linhas do DANFE: o parser distingue cabeçalhos, produtos e adicionais.
    const lines: string[] = [];
    let line: string[] = [];
    let previousY: number | undefined;
    for (const item of content.items) {
      if (!("str" in item)) continue;
      const y = item.transform[5] as number | undefined;
      if (previousY !== undefined && y !== undefined && Math.abs(y - previousY) > 2 && line.length) {
        lines.push(line.join(" "));
        line = [];
      }
      if (item.str) line.push(item.str);
      previousY = y;
      if (item.hasEOL && line.length) {
        lines.push(line.join(" "));
        line = [];
        previousY = undefined;
      }
    }
    if (line.length) lines.push(line.join(" "));
    const pageText = lines.join("\n");

    pages.push(pageText);
  }

  const text = pages
    .join("\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!text) {
    throw new Error(
      msg("Não encontrei texto neste PDF. Se for uma imagem digitalizada, será necessário aplicar OCR."),
    );
  }

  return text;
}