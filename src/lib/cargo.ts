import { msg } from "@/lib/messages";

export type CargoStatus =
  | "pendente"
  | "faturado"
  | "impressa"
  | "corte"
  | "cancelada"
  | "finalizada";

export const STATUSES: { key: CargoStatus; label: string; tone: string }[] = [
  { key: "pendente", label: msg("Pendente"), tone: "status-pendente" },
  { key: "faturado", label: msg("Faturado"), tone: "status-faturado" },
  { key: "impressa", label: msg("Impressa ag. CT-e"), tone: "status-impressa" },
  { key: "corte", label: msg("Erro"), tone: "status-corte" },
  { key: "cancelada", label: msg("Cancelada"), tone: "status-cancelada" },
  { key: "finalizada", label: msg("Finalizada"), tone: "status-finalizada" },
];

export const CARGA_CANCELADA_REASON = "Carga cancelada definitivamente" as const;
export const isCancelled = (l: Pick<CargoLoad, "status">) => l.status === "cancelada";

export const statusLabel = (s: string) =>
  s === "erro_virada" ? msg("Pendência") : (STATUSES.find((x) => x.key === s)?.label ?? s);

/** Pendência da virada só pode ir para finalizada; os demais seguem livres entre os status. */
export function allowedNextStatuses(current: string): string[] {
  if (current === "cancelada") return [];
  if (current === "erro_virada") return ["finalizada", "cancelada"];
  return STATUSES.map((s) => s.key).filter((k) => k !== current);
}

/** CT-e só para carga em "impressa" e no dia em que foi importada. */
export function canRequestCte(
  l: { status: string; created_at: string },
  today: string,
): { ok: boolean; reason?: string } {
  if (l.status !== "impressa") return { ok: false, reason: msg("Só cargas em Impressa ag. CT-e.") };
  return { ok: true };
}

/** Maior quantidade de pallets já levada pela placa. */
export function summarizePallets(rows: { pallets: number | string | null }[]) {
  const vals = rows.map((r) => Number(r.pallets ?? 0)).filter((n) => Number.isFinite(n));
  return { max: vals.length ? Math.max(...vals) : 0 };
}

/** Diferenças de produtos/caixas entre a agenda e a carga importada. */
export function diffAgendaProducts(
  agenda: { code: string; boxes: number }[],
  imported: { code: string; boxes: number }[],
): string[] {
  const sum = (xs: { code: string; boxes: number }[]) => {
    const m = new Map<string, number>();
    xs.forEach((x) => m.set(x.code.trim(), (m.get(x.code.trim()) ?? 0) + Number(x.boxes || 0)));
    return m;
  };
  const a = sum(agenda), b = sum(imported), out: string[] = [];
  new Set([...a.keys(), ...b.keys()]).forEach((code) => {
    const x = a.get(code), y = b.get(code);
    if (x === undefined) out.push(msg("{code} não estava na agenda ({y} cx)", { "code": code, "y": y }));
    else if (y === undefined) out.push(msg("{code} faltou (agenda {x} cx)", { "code": code, "x": x }));
    else if (x !== y) out.push(msg("{code}: agenda {x} cx, importado {y} cx", { "code": code, "x": x, "y": y }));
  });
  return out;
}

/** Valores operacionais estáveis; traduza apenas o rótulo na interface. */
export const CORTE_REASONS = ["Corte", "Aguardando valor no sistema", "Carga com erro"] as const;

export function cardTone(load: Pick<CargoLoad, "status" | "has_exit">): string {
  if (load.status === "finalizada") return load.has_exit === false ? "finalizada-sem" : "finalizada-com";
  return load.status;
}

export function cleanDestination(raw: string | null | undefined): string {
  return (raw ?? "")
    .replace(/\b(SPAL|SOLAR|FEMSA|CCSB|CD|CDD)\b/gi, " ")
    .replace(/^[\s\-–|/.:]+|[\s\-–|/.:]+$/g, "")
    .replace(/\s*[-–|]\s*[-–|]\s*/g, " - ")
    .replace(/\s{2,}/g, " ")
    .trim();
}

const norm = (v: string | null | undefined) => (v ?? "").toLowerCase().replace(/[^a-z0-9]/g, "");

export function matchesSearch(
  load: Pick<
    CargoLoad,
    "dt" | "dt_original" | "plate" | "plate_original" | "carrier" | "load_number" | "invoice_numbers" | "destination"
  >,
  q: string,
): boolean {
  const t = norm(q);
  if (!t) return true;
  // Transporte/placa antigos também acham a carga: quem procura pelo DT
  // anterior à troca precisa encontrar o mesmo card.
  return [
    load.dt,
    load.dt_original,
    load.plate,
    load.plate_original,
    load.carrier,
    load.load_number,
    load.invoice_numbers,
    load.destination,
  ].some((v) => norm(v).includes(t));
}

export const WAIT_ALERT_MIN = 30;

export type Profile = "faturamento" | "remessa";

export interface CargoLoad {
  id: string;
  load_date: string;
  load_number: string;
  origin: string | null;
  destination: string | null;
  destination_code: string | null;
  carrier: string | null;
  plate: string | null;
  dt: string | null;
  pallets: number | null;
  invoice_numbers: string | null;
  product_order: string | null;
  pallet_order: string | null;
  status: string;
  corte_reason: string | null;
  cte_requested_at: string | null;
  cte_received_at: string | null;
  wait_started_at: string;
  status_changed_at: string;
  finalized_at: string | null;
  source: string | null;
  created_at: string;
  linked_at?: string | null;
  has_exit?: boolean | null;
  liquidated_at?: string | null;
  liquidated_by?: string | null;
  liquidation_export_id?: string | null;
  plate_original?: string | null;
  dt_original?: string | null;
  observation?: string | null;
  deleted_at?: string | null;
  deleted_by?: string | null;
  delete_reason?: string | null;
  cargo_products?: { code: string | null; description: string | null; boxes: number | null }[];
}

export interface ParsedProduct {
  code: string;
  description: string;
  boxes: number;
  pallets?: number;
  sap_code?: string;
  raw_line?: string;
}

export interface ParsedLoad {
  load_date: string;
  load_number: string;
  origin: string;
  destination: string;
  destination_code: string;
  carrier: string;
  plate: string;
  dt: string;
  pallets: number;
  products: ParsedProduct[];
  warnings: string[];
}

export interface DestinationDirectoryEntry {
  center_code: string | null;
  name: string;
}

type DestinationPair = {
  destination: string | null | undefined;
  destination_code: string | null | undefined;
};

const normalizeCenter = (value: string | null | undefined) => (value ?? "").trim().toUpperCase();
const DESTINATION_GENERIC_WORDS = new Set(["SPAL", "CD", "OPL", "VENDA", "VENDAS", "FOB"]);

function destinationWords(value: string | null | undefined): Set<string> {
  const normalized = (value ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase();
  return new Set(
    normalized
      .split(/[^A-Z0-9]+/)
      .filter((word) => word && !DESTINATION_GENERIC_WORDS.has(word)),
  );
}

/** Aceita o nome resumido da Remessa, mas somente dentro do centro informado. */
export function destinationNamesMatch(
  imported: string | null | undefined,
  registered: string | null | undefined,
): boolean {
  const a = destinationWords(imported);
  const b = destinationWords(registered);
  if (!a.size || !b.size) return false;
  const aInB = [...a].every((word) => b.has(word));
  return aInB;
}

export function destinationPairMatches(a: DestinationPair, b: DestinationPair): boolean {
  return normalizeCenter(a.destination_code) === normalizeCenter(b.destination_code) &&
    destinationNamesMatch(a.destination, b.destination);
}

export function validateLoadDestination<T extends DestinationDirectoryEntry>(
  load: Pick<ParsedLoad, "load_number" | "destination" | "destination_code">,
  clients: readonly T[],
): { client: T | null; error: string | null } {
  const center = normalizeCenter(load.destination_code);
  const destination = load.destination.trim();
  const centerClients = clients.filter((client) => normalizeCenter(client.center_code) === center);
  const normalizedName = (value: string) => value.normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "").toUpperCase()
    .replace(/[^A-Z0-9]+/g, " ").trim();
  const exactMatches = clients.filter((client) => normalizedName(client.name) === normalizedName(destination));
  const nameMatches = exactMatches.length ? exactMatches : clients.filter((client) => destinationNamesMatch(destination, client.name));
  const suggestion = nameMatches.find((client) => normalizeCenter(client.center_code) !== center);
  const suggestionText = suggestion
    ? msg(" Para \"{destination}\", o cadastro aponta {center} - {name}.", {
      destination,
      center: normalizeCenter(suggestion.center_code) || msg("cliente sem centro"),
      name: suggestion.name,
    })
    : "";

  if (!destination) {
    return {
      client: null,
      error: msg("Carga {load_number}: informe o nome do destino para conferir com o centro. Importação bloqueada.", { "load_number": load.load_number }),
    };
  }

  if (center) {
    if (centerClients.length !== 1) {
      return {
        client: null,
        error: msg("Carga {load_number}: o centro {center} não foi identificado no cadastro.{suggestionText} Importação bloqueada.", { "load_number": load.load_number, "center": center, "suggestionText": suggestionText }),
      };
    }
    const client = centerClients[0]!;
    if ((exactMatches.length > 0 && !exactMatches.includes(client)) || !destinationNamesMatch(destination, client.name)) {
      return {
        client: null,
        error: msg("Carga {load_number}: o centro {center} pertence a \"{name}\", mas a carga informou \"{destination}\".{suggestionText} Corrija o centro ou o destino; importação bloqueada.", { "load_number": load.load_number, "center": center, "name": client.name, "destination": destination, "suggestionText": suggestionText }),
      };
    }
    return { client, error: null };
  }

  if (nameMatches.length === 1 && !normalizeCenter(nameMatches[0]!.center_code)) {
    return { client: nameMatches[0]!, error: null };
  }
  return {
    client: null,
    error: msg("Carga {load_number}: o destino \"{destination}\" sem centro não foi identificado com segurança no cadastro. Importação bloqueada.", { "load_number": load.load_number, "destination": destination }),
  };
}

export function agendaDestinationWarning(
  load: Pick<ParsedLoad, "load_number" | "destination" | "destination_code">,
  agenda: DestinationPair,
): string | null {
  if (destinationPairMatches(load, agenda)) return null;
  const imported = `${normalizeCenter(load.destination_code) || msg("sem centro")} - ${load.destination || msg("sem nome")}`;
  const scheduled = `${normalizeCenter(agenda.destination_code) || msg("sem centro")} - ${agenda.destination || msg("sem nome")}`;
  return msg("Carga {load_number}: o destino da Remessa ({imported}) difere da agenda ({scheduled}). Prevalece o destino validado da Remessa.", {
    load_number: load.load_number,
    imported,
    scheduled,
  });
}

export function normalizePlate(raw: string): string {
  return (raw || "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

export function dtSuffix(dt: string | null | undefined): string {
  const digits = (dt ?? "").replace(/\D/g, "");
  return digits ? digits.slice(-4) : "—";
}

export function formatPlateLine(
  load: Pick<CargoLoad, "plate" | "dt" | "carrier">,
  profile: Profile = "faturamento",
): string {
  const plate = normalizePlate(load.plate ?? "") || "—";
  const carrier = load.carrier || "—";
  if (profile === "remessa") return `${plate} | ${carrier}`;
  return `${plate} ED - ${dtSuffix(load.dt)} | ${carrier}`;
}

export function extractPlate(raw: string): string {
  return normalizePlate(raw).match(/[A-Z]{3}[0-9][A-Z0-9][0-9]{2}/)?.[0] ?? "";
}

export function isValidPlate(p: string): boolean {
  return /^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$/.test(normalizePlate(p));
}

export function minutesSince(iso: string, now = Date.now()): number {
  return Math.max(0, Math.floor((now - new Date(iso).getTime()) / 60000));
}

export function formatDuration(min: number): string {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h}h${String(m).padStart(2, "0")}` : `${m}min`;
}

export function todayISO(): string {
  const d = new Date();
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 10);
}

const MONTHS = ["jan", "fev", "mar", "abr", "mai", "jun", "jul", "ago", "set", "out", "nov", "dez"];

function toISODate(raw: string): string {
  const s = raw.trim();
  let m = s.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})$/);
  if (m) {
    const [, d = "", mo = "", yr = ""] = m;
    const y = yr.length === 2 ? `20${yr}` : yr;
    return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  m = s.toLowerCase().match(/^(\d{1,2})[/.\s-]([a-zç]{3})[a-zç]*\.?[/.\s-](\d{2,4})$/);
  if (m) {
    const [, d = "", mon = "", yr = ""] = m;
    const mo = MONTHS.indexOf(mon) + 1;
    if (mo > 0)
      return `${yr.length === 2 ? `20${yr}` : yr}-${String(mo).padStart(2, "0")}-${d.padStart(2, "0")}`;
  }
  m = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  return "";
}

const num = (v: string) => {
  const n = Number(
    String(v ?? "")
      .replace(/\./g, "")
      .replace(",", ".")
      .replace(/[^\d.-]/g, ""),
  );
  return Number.isFinite(n) ? n : 0;
};

const HEADER_MAP: Record<
  string,
  keyof Omit<ParsedLoad, "products" | "warnings"> | "code" | "description" | "boxes"
> = {
  data: "load_date",
  "data prevista": "load_date",
  carga: "load_number",
  "n carga": "load_number",
  "nº carga": "load_number",
  origem: "origin",
  "centro origem": "origin",
  destino: "destination",
  "centro destino": "destination_code",
  "cod destino": "destination_code",
  "código destino": "destination_code",
  transporte: "dt",
  transportadora: "carrier",
  placa: "plate",
  dt: "dt",
  pallets: "pallets",
  paletes: "pallets",
  codigo: "code",
  código: "code",
  cod: "code",
  descricao: "description",
  descrição: "description",
  produto: "description",
  caixas: "boxes",
  cx: "boxes",
  qtd: "boxes",
  quantidade: "boxes",
};

function splitRow(line: string): string[] {
  if (line.includes("\t")) return line.split("\t");
  if (line.includes(";")) return line.split(";");
  if (line.includes("|"))
    return line.split("|").filter((_, i, a) => !(i === 0 && (a[0] ?? "").trim() === ""));
  return line.split(/\s{2,}/);
}

/**
 * Parses pasted e-mail/spreadsheet text; each row is one product line, grouped by
 * Carga number. With a recognizable header row, columns are mapped by name;
 * otherwise rows are read positionally in the Remessa layout (see parsePositionalRows).
 */
export function parseCargoText(
  text: string,
  fallbackDate = todayISO(),
): { loads: ParsedLoad[]; errors: string[] } {
  const errors: string[] = [];
  const lines = text
    .split(/\r?\n/)
    .map((l) => l.trimEnd())
    .filter((l) => l.trim());
  let headerIdx = -1;
  let cols: (keyof typeof HEADER_MAP extends never
    ? never
    : (typeof HEADER_MAP)[string] | undefined)[] = [];
  for (let i = 0; i < lines.length; i++) {
    const cells = splitRow(lines[i] ?? "").map((c) => c.trim().toLowerCase());
    const mapped = cells.map((c) => HEADER_MAP[c]);
    if (mapped.includes("load_number") && mapped.filter(Boolean).length >= 3) {
      headerIdx = i;
      cols = mapped;
      break;
    }
  }
  if (headerIdx < 0) {
    const loads = parsePositionalRows(lines, fallbackDate);
    if (!loads.length) {
      errors.push(
        msg("Nenhuma carga reconhecida. Cole as linhas na ordem: Data, Nº Carga, Origem, Sigla destino, Destino, SKU, Descrição, Caixas, Pallets, Transportadora, Placa, Transporte (DT)."),
      );
    }
    return { loads, errors };
  }

  const byNumber = new Map<string, ParsedLoad>();
  for (let i = headerIdx + 1; i < lines.length; i++) {
    const cells = splitRow(lines[i] ?? "").map((c) => c.trim());
    const row: Partial<
      Record<
        | "load_date"
        | "load_number"
        | "origin"
        | "destination"
        | "destination_code"
        | "carrier"
        | "plate"
        | "dt"
        | "pallets"
        | "code"
        | "description"
        | "boxes",
        string
      >
    > = {};
    cols.forEach((k, j) => {
      if (k) row[k] = cells[j] ?? "";
    });
    const loadNumber = (row.load_number || "").trim();
    if (!loadNumber) continue;
    let load = byNumber.get(loadNumber);
    if (!load) {
      load = {
        load_date: toISODate(row.load_date || "") || fallbackDate,
        load_number: loadNumber,
        origin: row.origin || "",
        destination: row.destination || "",
        destination_code: (row.destination_code || "").trim().toUpperCase(),
        carrier: row.carrier || "",
        plate: normalizePlate(row.plate || ""),
        dt: (row.dt || "").replace(/\D/g, ""),
        pallets: num(row.pallets || "0"),
        products: [],
        warnings: [],
      };
      byNumber.set(loadNumber, load);
    } else {
      const check = (field: "origin" | "destination" | "carrier", v?: string) => {
        if (v && load![field] && v !== load![field])
          load!.warnings.push(msg("{field} divergente: \"{valor}\" x \"{v}\"", { "field": field, "valor": load![field], "v": v }));
      };
      check("origin", row.origin);
      check("destination", row.destination);
      check("carrier", row.carrier);
      const p = normalizePlate(row.plate || "");
      if (p && load.plate && p !== load.plate)
        load.warnings.push(msg("Placa divergente: {plate} x {p}", { "plate": load.plate, "p": p }));
      if (row.pallets && num(row.pallets) !== load.pallets)
        load.pallets = Math.max(load.pallets, num(row.pallets));
    }
    if (row.code || row.description) {
      load.products.push({
        code: row.code || "",
        description: row.description || "",
        boxes: num(row.boxes || "0"),
      });
    }
  }

  const loads = [...byNumber.values()];
  loads.forEach(addLoadWarnings);
  return { loads, errors };
}

function addLoadWarnings(l: ParsedLoad) {
  if (!l.plate) l.warnings.push(msg("Placa não encontrada"));
  else if (!isValidPlate(l.plate)) l.warnings.push(msg("Placa fora do padrão: {plate}", { "plate": l.plate }));
  if (!l.dt) l.warnings.push(msg("Transporte não encontrado"));
  if (!l.carrier) l.warnings.push(msg("Transportadora não encontrada"));
  if (!l.products.length) l.warnings.push(msg("Nenhum produto encontrad"));
  if (l.products.some((p) => !p.boxes)) l.warnings.push(msg("Produto com 0 caixas"));
}

const blank = (v: string | undefined) => {
  const t = (v ?? "").trim();
  return t === "-" || t === "—" || /^#N\/?D$/i.test(t) ? "" : t;
};

export function parsePositionalRows(lines: string[], fallbackDate = todayISO()): ParsedLoad[] {
  const byNumber = new Map<string, ParsedLoad>();
  let last: ParsedLoad | undefined;
  for (const line of lines) {
    const raw = splitRow(line);
    if (blank(raw[0]) === "" && toISODate(blank(raw[1])) && raw.length > 12) raw.shift();
    const c = raw.map(blank);
    const [
      date = "",
      loadNumber = "",
      origin = "",
      destCode = "",
      destName = "",
      code = "",
      description = "",
      boxes = "",
      pallets = "",
      carrier = "",
    ] = c;
    const tail = c.slice(10);
    const dtCell = tail.find((v) => /^\d{6,}$/.test(v.replace(/[.\s]/g, ""))) ?? "";
    const plateCell =
      tail.find((v) => extractPlate(v)) ??
      (tail.length <= 2 && tail[0] !== dtCell ? (tail[0] ?? "") : "");
    const plate = extractPlate(plateCell) || normalizePlate(plateCell);
    const dt = dtCell.replace(/\D/g, "");
    const hasProduct = !!(code || description);
    const hasLoadInfo = !!(toISODate(date) || destCode || destName || carrier || plate || dt);

    let load: ParsedLoad | undefined;
    if (loadNumber && /^[\w./-]+$/.test(loadNumber) && (hasProduct || hasLoadInfo)) {
      load = byNumber.get(loadNumber);
      if (!load) {
        load = {
          load_date: toISODate(date) || fallbackDate,
          load_number: loadNumber,
          origin,
          destination: destName,
          destination_code: destCode.toUpperCase(),
          carrier,
          plate,
          dt,
          pallets: 0,
          products: [],
          warnings: [],
        };
        byNumber.set(loadNumber, load);
      } else {
        const fill = (
          field: "origin" | "destination" | "destination_code" | "carrier" | "plate" | "dt",
          v: string,
          label: string,
        ) => {
          if (!v) return;
          if (!load![field]) load![field] = v;
          else if (load![field] !== v && !load!.warnings.some((w) => w.startsWith(label)))
            load!.warnings.push(msg("{label} divergente: \"{valor}\" x \"{v}\"", { "label": label, "valor": load![field], "v": v }));
        };
        fill("origin", origin, "Origem");
        fill("destination", destName, "Destino");
        fill("destination_code", destCode.toUpperCase(), "Sigla destino");
        fill("carrier", carrier, "Transportadora");
        fill("plate", plate, "Placa");
        fill("dt", dt, "DT");
      }
      last = load;
    } else if (!loadNumber && hasProduct && last) {
      load = last;
    }
    if (!load || !hasProduct) continue;
    load.products.push({
      code: /^\d{1,3}(\.\d{3})+$/.test(code) ? code.replace(/\./g, "") : code,
      description,
      boxes: num(boxes),
      pallets: num(pallets),
      ...(toISODate(date) && loadNumber && raw.length >= 12
        ? { raw_line: raw.map((value) => value.trim()).join("\t") }
        : {}),
    });
    load.pallets += num(pallets);
  }
  const loads = [...byNumber.values()].filter((l) => l.products.length || l.plate || l.dt);
  loads.forEach(addLoadWarnings);
  return loads;
}

function csvCell(v: unknown): string {
  let s = v == null ? "" : String(v);
  // Neutraliza fórmulas: prefixa com apóstrofo quando começa com = + - @ ou tab/CR
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

export function toCSV(rows: Record<string, unknown>[]): string {
  const columns = Object.keys(rows[0] ?? {});
  return [
    columns.map(csvCell).join(";"),
    ...rows.map((row) => columns.map((column) => csvCell(row[column])).join(";")),
  ].join("\n");
}

export function downloadCSV(name: string, rows: Record<string, unknown>[]) {
  const blob = new Blob(["\ufeff" + toCSV(rows)], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

/** CT-e manual: mantém o modelo atual para as demais transportadoras e usa o novo padrão para RITMO. */
export function buildCteEmail(
  loads: Pick<CargoLoad, "dt" | "plate" | "carrier">[],
  greeting = new Date().getHours() < 12 ? "Bom dia" : "Boa tarde",
) {
  const carrier = loads[0]?.carrier?.trim() || "—";
  const plates = loads.map((l) => normalizePlate(l.plate ?? "") || "—");
  const isRitmo = carrierMatches("RITMO", carrier);

  if (isRitmo) {
    const transportesEPlacas = loads
      .map((load, index) => {
        const transporte = load.dt?.trim() || "—";
        const placa = normalizePlate(load.plate ?? "").replace(/ED$/i, "") || "—";
        return `${transporte} ${placa}`;
      })
      .join(", ");

    const subject =
      `SOLICITAÇÃO CTE MANUAL SP URGENTE*** | Transporte: ${transportesEPlacas}`;

    const body = [
      `${greeting},`,
      "",
      "Por gentileza, proceder com o CTE manual, o mesmo não está evoluindo",
      "",
      "Segue NF em anexo!",
      "",
      "[Incluir evidência do Triangulus]",
    ].join("\n");

    return { subject, body };
  }

  const subject = `Emissão CTe manual - ${carrier.toUpperCase()}  ${plates.join(", ")}`;
  const multi = loads.length > 1;
  const data = loads
    .map((l, i) => {
      const n = multi ? ` ${i + 1}` : "";
      return `Transporte${n}: 400${l.dt ?? "—"}\nPlaca${n}: ${plates[i]}`;
    })
    .join("\n\n");

  const body = [
    `${greeting},`,
    "",
    `Por gentileza nos apoiar com o desacordo ${multi ? "dos seguintes transportes" : "do seguinte transporte"} para que a ${carrier} siga com a emissão do CT-e manual, segue dados abaixo:`,
    "",
    data,
    "",
    "[Cole aqui a evidência do Triangulus]",
  ].join("\n");

  return { subject, body };
}

/** NF / ordem lists are stored as comma-separated text. */
export const splitList = (v: string | null | undefined) =>
  (v ?? "").split(/[,;\s]+/).map((x) => x.trim()).filter(Boolean);

export const joinList = (xs: string[]) => (xs.length ? [...new Set(xs)].join(", ") : null);

/** Nossa série é 2 somente quando a NF não traz uma série explícita. */
export function normalizeInvoiceNumbers(value: string | null | undefined): string | null {
  return joinList(splitList(value).map((nf) => /^\d+$/.test(nf) ? `${nf}-2` : nf));
}


export interface CatalogProduct {
  code: string;
  description: string;
  boxes_per_pallet: number;
  sap_code?: string | null;
  short_name?: string | null;
}

/** Catalog entry by the client's code (as imported) or by our SAP code. */
export function findCatalog<T extends Pick<CatalogProduct, "code" | "sap_code">>(
  catalog: T[],
  code: string | null | undefined,
): T | undefined {
  const c = (code ?? "").trim().toUpperCase();
  if (!c) return undefined;
  return (
    catalog.find((x) => x.code.toUpperCase() === c) ??
    catalog.find((x) => (x.sap_code ?? "").toUpperCase() === c)
  );
}

/** SAP code + boxes as two side-by-side spreadsheet cells (tab-separated). */
export const sapClipboard = (sapCode: string, boxes: number) => `${sapCode}\t${Math.round(boxes)}`;

/** Plate as typed in SAP: plate followed by "  ED" (two leading spaces). */
export const plateClipboard = (plate: string | null | undefined) => `${normalizePlate(plate ?? "")}  ED`;

/** pt-BR number display: 3600 → "3.600", 2.5 → "2,5". */
export const fmtNum = (n: number | string | null | undefined) =>
  Number(n ?? 0).toLocaleString("pt-BR", { maximumFractionDigits: 2 });

/** "45s", "12 min", "2h 05min". */
export function formatElapsed(ms: number): string {
  const s = Math.max(0, Math.floor(ms / 1000));
  if (s < 60) return `${s}s`;
  const m = Math.floor(s / 60);
  if (m < 60) return `${m} min`;
  return `${Math.floor(m / 60)}h ${String(m % 60).padStart(2, "0")}min`;
}

export function localDay(iso: string): string {
  const d = new Date(iso);
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}

export const refDay = (
  l: Partial<Pick<CargoLoad, "created_at" | "linked_at" | "source" | "wait_started_at">>,
) => {
  const entrada = l.linked_at ?? l.created_at;
  return entrada ? localDay(entrada) : "";
};

export const importedToday = (
  l: Partial<Pick<CargoLoad, "created_at" | "linked_at" | "source" | "wait_started_at">>,
  today = todayISO(),
) => refDay(l) === today;

export function cteTimer(l: Pick<CargoLoad, "cte_requested_at" | "wait_started_at">) {
  const requested = !!l.cte_requested_at && l.cte_requested_at >= l.wait_started_at;
  return requested
    ? { label: msg("Solicitado há"), since: l.cte_requested_at! }
    : { label: msg("Atualizado há"), since: l.wait_started_at };
}

export function checkBoxes(products: ParsedProduct[], catalog: CatalogProduct[]): string[] {
  const out: string[] = [];
  for (const p of products) {
    const c = findCatalog(catalog, p.code);
    if (!c || !p.pallets || !Number(c.boxes_per_pallet)) continue;
    const expected = Math.round(p.pallets * Number(c.boxes_per_pallet));
    if (expected !== p.boxes) out.push(msg("{code}: {boxes} cx, esperado {expected} ({pallets} pal × {boxes_per_pallet})", { "code": p.code, "boxes": p.boxes, "expected": expected, "pallets": p.pallets, "boxes_per_pallet": c.boxes_per_pallet }));
  }
  return out;
}

/** MB: boxes typed per product → pallets from the catalog. */
export const palletsFor = (boxes: number, perPallet: number) =>
  perPallet > 0 ? Math.round((boxes / perPallet) * 100) / 100 : 0;

/** Contacts registered as e.g. "RITMO" match a load carrier like "Ritmo Logística". */
export function carrierMatches(contactCarrier: string | null | undefined, loadCarrier: string | null | undefined) {
  const n = (v: string | null | undefined) =>
    (v ?? "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toUpperCase().replace(/[^A-Z0-9]/g, "");
  const a = n(contactCarrier), b = n(loadCarrier);
  return !!a && !!b && (b.includes(a) || a.includes(b));
}

/** Para = Torre + transportadora; Cc = cópia fixa do setor. */
export function cteRecipients(
  contacts: { kind: string; email: string; carrier: string | null }[],
  loadCarrier: string | null | undefined,
) {
  return {
    to: contacts.filter((c) => c.kind === "to_fixed" || (c.kind === "carrier" && carrierMatches(c.carrier, loadCarrier))).map((c) => c.email),
    cc: contacts.filter((c) => c.kind === "cc_fixed").map((c) => c.email),
  };
}

export type ListFilters = {
  /** Status ocultos na lista (pode marcar vários). */
  hideStatuses: CargoStatus[];
};

export const NO_FILTERS: ListFilters = { hideStatuses: [] };

/** Cargas previstas para hoje (pela data prevista, não pela importação). */
export const showsInToday = (l: Pick<CargoLoad, "load_date">, today: string) => l.load_date === today;

/**
 * Cargas futuras que ainda não entraram no fluxo.
 * Se foram importadas ou vinculadas hoje, ficam liberadas mesmo com data prevista futura.
 */
export const isFutureLoad = (
  l: Pick<CargoLoad, "load_date"> &
    Partial<Pick<CargoLoad, "created_at" | "linked_at" | "source" | "status" | "wait_started_at">>,
  today: string,
) => {
  if (l.status === "cancelada") return false;
  if (l.load_date <= today) return false;
  if (importedToday(l, today)) return false;
  return true;
};

/** Ainda aguardando a Remessa: fora das listas principais. Cancelada só fica para consulta. */
export const isAgendaLocked = (
  l: Pick<CargoLoad, "plate" | "carrier"> & Partial<Pick<CargoLoad, "status">>,
) => l.status !== "cancelada" && !l.plate && !l.carrier;

const IMPORT_PENDING_AFTER_MS = 24 * 60 * 60 * 1000;
/** Verdadeiro nas primeiras 24 horas depois da importação. */
export const isRecentlyImported = (
  l: Pick<CargoLoad, "created_at">,
  now = Date.now(),
) => {
  const createdAt = Date.parse(l.created_at);
  return Number.isFinite(createdAt) && now - createdAt < IMPORT_PENDING_AFTER_MS;
};
/** Vira pendência 24 horas após a importação, exceto se finalizada com saída. */
/** Vira pendência 24 horas após a importação, exceto finalizada com saída ou cancelada. */
export const isOverdue = (
  l: Pick<CargoLoad, "created_at" | "status" | "has_exit">,
  now = Date.now(),
) => {
  const createdAt = Date.parse(l.created_at);
  if (!Number.isFinite(createdAt)) return false;
  const passouUmDia = now - createdAt >= IMPORT_PENDING_AFTER_MS;
  const encerrada =
    l.status === "cancelada" || (l.status === "finalizada" && l.has_exit === true);
  return passouUmDia && !encerrada;
};

/** O cronômetro só faz sentido em carga do dia que ainda está em andamento. */
export const countsTime = (l: Pick<CargoLoad, "load_date" | "status">, today: string) =>
  l.load_date <= today &&
  l.status !== "finalizada" &&
  l.status !== "cancelada" &&
  l.status !== "pendente_remessa";

/** Motivo do card bloqueado, para o title. */
export function lockReason(l: Pick<CargoLoad, "plate" | "carrier" | "load_date">, today: string): string | null {
  if (isAgendaLocked(l)) return msg("Aguardando Remessa");
  if (isFutureLoad(l, today)) return msg("Carga futura");
  return null;
}

/**
 * A carga aparece na lista com os status selecionados no filtro?
 * Finalizada SEM saída nunca some: ela ainda precisa do registro de saída,
 * então ocultar "finalizada" esconde só a finalizada COM saída.
 */
export function isStatusVisible(
  l: Pick<CargoLoad, "status" | "has_exit">,
  selectedStatuses: readonly string[],
): boolean {
  if (l.status === "finalizada" && l.has_exit === false) return true;
  return selectedStatuses.includes(l.status);
}

/** Aplica o filtro do funil: esconde o status escolhido. */
export function applyFilters<T extends Pick<CargoLoad, "status" | "has_exit">>(loads: T[], filters: ListFilters): T[] {
  if (!filters.hideStatuses.length) return loads;
  return loads.filter(
    (l) =>
      !filters.hideStatuses.includes(l.status as CargoStatus) ||
      (l.status === "finalizada" && l.has_exit === false),
  );
}

/** Ordena: prontas primeiro, aguardando Remessa por último. */
export function sortByReadiness<T extends Pick<CargoLoad, "plate" | "carrier" | "status" | "load_date">>(
  loads: T[],
  today: string,
): T[] {
  const rank = (l: T) => {
    if (isAgendaLocked(l)) return 3;
    if (l.status === "finalizada" || l.status === "cancelada") return 1;
    if (isFutureLoad(l, today)) return 2;
    return 0;
  };
  return [...loads].sort((a, b) => {
    const d = rank(a) - rank(b);
    if (d) return d;
    return a.load_date === b.load_date ? 0 : a.load_date < b.load_date ? 1 : -1;
  });
}

export const needsMbDt = (l: Pick<CargoLoad, "source" | "dt" | "status">) =>
  l.status !== "cancelada" &&
  (l.source ?? "").toUpperCase() === "MB" &&
  !(l.dt ?? "").trim();

/** Destinatários separados por ";" (o Outlook reconhece os contatos com ";"). */
export function mailtoHref(to: string[], cc: string[], subject: string, body: string, senderEmail?: string | null) {
  const sender = senderEmail?.trim().toLowerCase();
  const withoutSender = (emails: string[]) => sender
    ? emails.filter((email) => email.trim().toLowerCase() !== sender)
    : emails;
  const recipients = withoutSender(to);
  const copies = withoutSender(cc);
  const corpo = body.replace(/\r?\n/g, "\r\n");
  const params = [
    `subject=${encodeURIComponent(subject)}`,
    copies.length ? `cc=${copies.map((e) => encodeURIComponent(e)).join(";")}` : "",
    `body=${encodeURIComponent(corpo)}`,
  ]
    .filter(Boolean)
    .join("&");
  return `mailto:${recipients.map((e) => encodeURIComponent(e)).join(";")}?${params}`;
}

export function buildDtSwapEmail({
  oldDt,
  newDt,
  plate,
  carrier,
  cteAuto,
  motivo,
  nfs,
  mencaoTransportadora,
  mencaoTorre,
  mencaoAbastecimento,
  greeting = new Date().getHours() < 12 ? msg("Bom dia") : msg("Boa tarde"),
}: {
  oldDt: string;
  newDt: string;
  plate: string | null;
  carrier: string | null;
  cteAuto: boolean;
  motivo: string;
  nfs: string;
  mencaoTransportadora: string;
  mencaoTorre: string;
  mencaoAbastecimento: string;
  greeting?: string;
}) {
  const p = normalizePlate(plate ?? "") || "—";
  const transp = (carrier ?? "—").trim().toUpperCase();
  const subject = msg("Troca de DT - {carrier} - {plate} | {oldDt} -> {newDt}", {
    carrier: transp,
    plate: p,
    oldDt: oldDt || "—",
    newDt,
  });
  const body = [
    msg("{greeting},", { greeting }),
    "",
    msg("Por gentileza,"),
    "",
    cteAuto
      ? msg("<{mention}>, poderia checar a existência de MDF-e para esse transporte? Caso tenha, cancelar para darmos sequência!", { mention: mencaoTransportadora })
      : msg("<{mention}>, cancelar CT-e para seguirmos com a alteração!", { mention: mencaoTransportadora }),
    cteAuto
      ? msg("<{mention}>, nos apoiar com o cancelamento do CT-e troca de transporte devido {reason}.", { mention: mencaoTorre, reason: motivo })
      : msg("<{mention}>, nos apoiar com a troca de transporte devido {reason}.", { mention: mencaoTorre, reason: motivo }),
    "",
    msg("<{mention}>, desconsiderar NF's {invoices}, estas serão canceladas.", {
      mention: mencaoAbastecimento,
      invoices: nfs || "—",
    }),
    "",
    msg("Transporte antigo: {oldDt}", { oldDt: oldDt || "—" }),
    msg("Transporte novo: {newDt}", { newDt }),
  ].join("\n");
  return { subject, body };
}

/* ------------------------------------------------------------------ */
/* CT-e em lote (seleção múltipla no Faturamento)                      */
/* ------------------------------------------------------------------ */

/** Todas as cargas da seleção precisam ser da mesma transportadora. */
export function canSelectWith<T extends Pick<CargoLoad, "carrier">>(
  load: T,
  others: T[],
  _today?: string,
): boolean {
  if (!others.length) return true;
  const base = (others[0]?.carrier ?? "").trim().toUpperCase();
  return (load.carrier ?? "").trim().toUpperCase() === base;
}

/** Antes de montar o e-mail: precisa haver carga, todas no status certo. */
export function validateCteSelection<T extends Pick<CargoLoad, "status" | "carrier">>(
  loads: T[],
  _today?: string,
): { ok: boolean; error?: string } {
  if (!loads.length) return { ok: false, error: msg("Selecione ao menos uma carga") };
  const wrong = loads.filter((l) => l.status !== "impressa");
  if (wrong.length) return { ok: false, error: msg("Só cargas em \"Impressa ag. CT-e\" entram no e-mail") };
  const carriers = new Set(loads.map((l) => (l.carrier ?? "").trim().toUpperCase()));
  if (carriers.size > 1) return { ok: false, error: msg("Selecione cargas de uma só transportadora") };
  return { ok: true };
}

/* ==================================================================== */
/* E-mails de importação (Remessa -> Faturamento)                        */
/* ==================================================================== */

/** Para = contatos com o "imp" ligado (Faturamento); Cc = cópia fixa (conferentes). */
export function importRecipients(
  contacts: { kind: string; email: string; carrier: string | null; gets_import?: boolean | null }[],
) {
  return {
    to: contacts.filter((c) => c.gets_import === true).map((c) => c.email),
    cc: contacts.filter((c) => c.kind === "cc_fixed").map((c) => c.email),
  };
}

export function buildImportEmail(loads: ParsedLoad[]) {
  const subject = msg("Carregamento");
  const brDate = (iso: string) => {
    const [y, m, d] = (iso || "").split("-");
    return d && m && y ? `${d}/${m}/${y}` : iso || "—";
  };
  // O Outlook recebe texto puro: nenhum campo pode introduzir uma quebra de linha extra.
  const cell = (value: string | null | undefined) =>
    (value ?? "").replace(/\s+/g, " ").trim() || "—";

  const blocks = loads.map((l) =>
    l.products.map((p) =>
      (p.raw_line?.split("\t").length ?? 0) >= 12 ? p.raw_line!.split("\t").map((value) => value.trim()).join(" | ") :
        [
          brDate(l.load_date),
          cell(l.load_number),
          cell(l.origin),
          cell(l.destination_code),
          cell(l.destination),
          cell(p.sap_code || p.code),
          cell(p.description),
          fmtNum(p.boxes),
          fmtNum(p.pallets ?? 0),
          cell(l.carrier),
          normalizePlate(l.plate || "") || "—",
          cell(l.dt),
        ].join(" | "),
      // Quebra suave: o Outlook não deve criar outro parágrafo entre SKUs.
    ).join("\u2028"),
  );

  return { subject, body: [msg("Segue dados para faturamento:"), ...blocks].join("\n\n").trimEnd() };
}

/* ==================================================================== */
/* Agenda do dia seguinte (Faturamento)                                  */
/* ==================================================================== */

export interface ParsedAgenda {
  load_date: string;
  load_number: string;
  dt: string;
  origin: string;
  destination: string;
  destination_code: string;
  pallets: number;
  products: ParsedProduct[];
  warnings: string[];
}

const AG = {
  date: 1, loadNumber: 2, origin: 3, destCode: 4, destName: 5,
  code: 6, description: 7, boxes: 8, pallets: 9, dt: 13,
} as const;

export function parseAgenda(rows: unknown[][]): { loads: ParsedAgenda[]; errors: string[] } {
  const errors: string[] = [];
  const byNumber = new Map<string, ParsedAgenda>();

  let start = 0;
  for (let i = 0; i < rows.length; i++) {
    const linha = rows[i] ?? [];
    if (linha.some((v) => String(v ?? "").trim() === "N° da Carga")) {
      start = i + 1;
      break;
    }
  }

  for (let i = start; i < rows.length; i++) {
    const c = rows[i] ?? [];
    const cell = (idx: number) => c[idx] ?? null;
    const txt = (idx: number) => String(cell(idx) ?? "").trim();

    const numero = txt(AG.loadNumber).replace(/\s/g, "");
    if (!numero || !/^[\w./-]+$/.test(numero)) continue;

    // O leitor devolve Date; se vier número/texto, converte.
    const rawDate = cell(AG.date);
    const dia =
      rawDate instanceof Date
        ? rawDate.toISOString().slice(0, 10)
        : toISODate(txt(AG.date)) || todayISO();

    let load = byNumber.get(numero);
    if (!load) {
      load = {
        load_date: dia,
        load_number: numero,
        dt: "",
        origin: txt(AG.origin).toUpperCase(),
        destination: txt(AG.destName) || txt(AG.destCode),
        destination_code: txt(AG.destCode).toUpperCase(),
        pallets: 0,
        products: [],
        warnings: [],
      };
      byNumber.set(numero, load);
    }

    const dt = txt(AG.dt).replace(/\D/g, "");
    if (dt) load.dt = dt;

    const nPallets = num(txt(AG.pallets));
    const code = txt(AG.code);
    const description = txt(AG.description);
    if (code || description) {
      load.products.push({
        code,
        description,
        boxes: num(txt(AG.boxes)),
        pallets: nPallets,
        raw_line: [dia, numero, txt(AG.origin), txt(AG.destCode), txt(AG.destName), code, description].join(" | "),
      });
    }
    load.pallets += nPallets;
  }

  const loads = [...byNumber.values()];
  for (const l of loads) {
    if (!l.dt) l.warnings.push(msg("Transporte ausente na agenda"));
    if (!l.destination_code) l.warnings.push(msg("Sigla de destino ausente"));
  }
  if (!loads.length) errors.push(msg("Nenhuma carga reconhecida na agenda"));
  return { loads, errors };
}

/* ==================================================================== */
/* Liquidação                                                            */
/* ==================================================================== */

export interface LiquidationCriteria {
  from?: string;
  to?: string;
  productCode?: string;
  user?: string;
}

/**
 * Cargas elegíveis: finalizada com saída (has_exit !== false), não liquidada
 * e não excluída. O período olha a data prevista, não a de finalização.
 */
export function filterLiquidation<T extends CargoLoad>(loads: T[], criterios: LiquidationCriteria): T[] {
  return loads.filter((l) => {
    if (l.status !== "finalizada") return false;
    if (l.has_exit === false) return false;
    if (criterios.from && l.load_date < criterios.from) return false;
    if (criterios.to && l.load_date > criterios.to) return false;
    if (criterios.productCode) {
      const alvo = normalizePlate(criterios.productCode);
      const tem = (l as { cargo_products?: { code: string | null }[] }).cargo_products
        ?.some((p) => normalizePlate(p.code ?? "") === alvo);
      if (!tem) return false;
    }
    return true;
  });
}

/** Rótulo do critério, usado no CSV e no resumo da tela. */
export function liquidationLabel(criterios: LiquidationCriteria): string {
  const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;
  const partes: string[] = [];
  if (criterios.from && criterios.to) partes.push(`De ${br(criterios.from)} a ${br(criterios.to)}`);
  else if (criterios.from) partes.push(`A partir de ${br(criterios.from)}`);
  else if (criterios.to) partes.push(`Até ${br(criterios.to)}`);
  if (criterios.productCode) partes.push(`Produto ${criterios.productCode}`);
  if (criterios.user) partes.push(`Faturado por ${criterios.user}`);
  return partes.length ? partes.join(" | ") : "Todos transportes pendentes de liquidação";
}

export const isAwaitingRemessa = (l: Pick<CargoLoad, "plate" | "carrier">) => isAgendaLocked(l);

export function statusOrderRank(
  l: Pick<CargoLoad, "status" | "has_exit"> & { liquidated_at?: string | null },
): number {
  if (l.status === "pendente") return 0;
  if (l.status === "corte") return 1;
  if (l.status === "faturado") return 2;
  if (l.status === "impressa") return 3;
  if (l.status === "finalizada") {
    if (l.liquidated_at) return 6;
    return l.has_exit === false ? 4 : 5;
  }
  if (l.status === "cancelada") return 7;
  return 8;
}

/** Ordena: status, mantendo a ordem original dentro de cada grupo. */
export function sortByStatusOrder<
  T extends Pick<CargoLoad, "status" | "has_exit"> & { liquidated_at?: string | null },
>(loads: T[]): T[] {
  return [...loads].sort((a, b) => statusOrderRank(a) - statusOrderRank(b));
}

/** Retorna o maior volume de paletes já levado pela placa, se a carga atual passar dele; senão null. */
export function excedePaletesHistorico(
  pallets: number | null | undefined,
  historico: { load_date: string; load_number: string; pallets: number }[],
  atual: { load_date: string; load_number: string },
): number | null {
  const outras = historico.filter(
    (h) => h.load_date <= atual.load_date &&
      !(h.load_date === atual.load_date && h.load_number === atual.load_number),
  );
  if (!outras.length) return null;
  const max = Math.max(...outras.map((h) => Number(h.pallets ?? 0)));
  return Number(pallets ?? 0) > max ? max : null;
}
