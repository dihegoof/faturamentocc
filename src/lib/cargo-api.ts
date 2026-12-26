import { supabase } from "@/integrations/supabase/client";
import type { Database, Json } from "@/integrations/supabase/types";
import { agendaDestinationWarning, normalizeInvoiceNumbers, validateLoadDestination } from "./cargo";
import type { CargoLoad, CargoStatus, ParsedAgenda, ParsedLoad, Profile } from "./cargo";
import { msg } from "@/lib/messages";
import { z } from "zod";

export async function fetchLoadsByDate(date: string): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*")
    .eq("load_date", date)
    .is("deleted_at", null)
    .order("created_at");
  if (error) throw error;
  return data as CargoLoad[];
}

export async function fetchLoadsRange(from: string, to: string): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*")
    .is("deleted_at", null)
    .gte("load_date", from)
    .lte("load_date", to)
    .order("load_date", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return data as CargoLoad[];
}

/** Loads predicted from `from` on (future dates included) plus anything imported since `createdSince`. */
export async function fetchLoadsSince(from: string, createdSince: string): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*, cargo_products(code, description, boxes)")
    .is("deleted_at", null)
    .or(`load_date.gte.${from},created_at.gte.${createdSince}`)
    .order("load_date", { ascending: false })
    .limit(1000);
  if (error) throw error;
  return data as unknown as CargoLoad[];
}

export async function searchByPlate(plate: string): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*")
    .is("deleted_at", null)
    .ilike("plate", `%${plate}%`)
    .order("load_date", { ascending: false })
    .limit(100);
  if (error) throw error;
  return data as CargoLoad[];
}

export async function fetchLoadDetail(id: string) {
  const { data: head, error: he } = await supabase
    .from("cargo_loads")
    .select("id")
    .eq("id", id)
    .is("deleted_at", null)
    .maybeSingle();
  if (he) throw he;
  if (!head) throw new Error(msg("Carga excluída ou inexistente."));
  const [products, history] = await Promise.all([
    supabase.from("cargo_products").select("*").eq("load_id", id).order("created_at"),
    supabase.from("cargo_history").select("*").eq("load_id", id).order("created_at"),
  ]);
  if (products.error) throw products.error;
  if (history.error) throw history.error;
  return { products: products.data, history: history.data };
}

export type Client = Database["public"]["Tables"]["clients"]["Row"];
export type ClientInput = Omit<
  Database["public"]["Tables"]["clients"]["Insert"],
  "id" | "created_at"
>;

export async function fetchClients(): Promise<Client[]> {
  const { data, error } = await supabase.from("clients").select("*").order("name");
  if (error) throw error;
  return data;
}

export async function fetchClientForLoad(centerCode: string, destination: string): Promise<Client | null> {
  const center = centerCode.trim().toUpperCase();
  if (center) {
    const { data, error } = await supabase
      .from("clients")
      .select("*")
      .eq("center_code", center)
      .limit(1)
      .maybeSingle();
    if (error) throw error;
    if (data) return data;
  }

  const name = destination.trim();
  if (!name) return null;
  const { data, error } = await supabase
    .from("clients")
    .select("*")
    .eq("name", name)
    .limit(1)
    .maybeSingle();
  if (error) throw error;
  return data;
}

export async function saveClient(input: ClientInput, id?: string) {
  const { error } = id
    ? await supabase.from("clients").update(input).eq("id", id)
    : await supabase.from("clients").insert(input);
  if (error) throw error;
}

export async function deleteClient(id: string) {
  const { error } = await supabase.from("clients").delete().eq("id", id);
  if (error) throw error;
}

export async function fetchContacts() {
  const { data, error } = await supabase.from("cte_contacts").select("*").order("name");
  if (error) throw error;
  return data;
}

export async function addContact(c: {
  name: string;
  email: string;
  carrier?: string;
  phone?: string;
}) {
  const { error } = await supabase.from("cte_contacts").insert(c);
  if (error) throw error;
}

export async function logEvent(
  load_id: string,
  event: string,
  profile: Profile,
  details?: string,
  from_status?: string,
  to_status?: string,
) {
  await supabase.from("cargo_history").insert({
    load_id,
    event,
    profile,
    details: details ?? null,
    from_status: from_status ?? null,
    to_status: to_status ?? null,
  });
}

export type LoadPatch = Partial<Omit<CargoLoad, "cargo_products">>;

/** Patch actually written: a status change also restarts the timers. */
export function buildLoadPatch(load: CargoLoad, patch: LoadPatch): LoadPatch {
  const full: LoadPatch = { ...patch };
  if (patch.invoice_numbers !== undefined) full.invoice_numbers = normalizeInvoiceNumbers(patch.invoice_numbers);
  if (patch.status && patch.status !== load.status) {
    const now = new Date().toISOString();
    full.status_changed_at = now;
    full.wait_started_at = now;
    if (patch.status === "finalizada") full.finalized_at = now;
  }
  return full;
}

export async function updateLoad(
  load: CargoLoad,
  patch: LoadPatch,
  event: string,
  profile: Profile,
  details?: string,
  full: LoadPatch = buildLoadPatch(load, patch),
) {
  const statusChanged = !!patch.status && patch.status !== load.status;
  const { error } = await supabase.from("cargo_loads").update(full).eq("id", load.id);
  if (error) throw error;
  // History is not awaited so the action finishes on the single update round trip.
  void logEvent(
    load.id,
    event,
    profile,
    details,
    statusChanged ? load.status : undefined,
    statusChanged ? (patch.status as CargoStatus) : undefined,
  ).catch(() => undefined);
}

export async function importLoads(
  loads: ParsedLoad[],
  source: string,
  profile: Profile = "remessa",
  opts: {
    /** Avisa o avanço da importação (quantas cargas já foram processadas). */
    onProgress?: (done: number, total: number) => void;
  } = {},
) {
  let inserted = 0;
  let linked = 0;
  const skipped: string[] = [];
  const bloqueadas: string[] = [];
  const warnings: string[] = [];

  const [agendaOn, catalog, clients] = await Promise.all([
    agendaSyncOn().catch(() => false),
    fetchCatalog().catch(() => [] as CatalogRow[]),
    fetchClients(),
  ]);
  const norm = (v: string | null | undefined) => (v ?? "").trim().toUpperCase();
  const porPallet = (code: string) => {
    const c = catalog.find((x) => norm(x.code) === norm(code) || norm(x.sap_code) === norm(code));
    return Number(c?.boxes_per_pallet ?? 0);
  };
  const caixasDe = (code: string, pallets: number, boxes: number) => {
    const per = porPallet(code);
    return per > 0 && pallets > 0 ? Math.round(pallets * per) : boxes;
  };

  type LinhaRemessa = ParsedLoad["products"][number];

  /** Remove cópias idênticas e soma linhas diferentes do mesmo produto. */
  const consolidarProdutos = (linhas: LinhaRemessa[]): LinhaRemessa[] => {
    const unicas = new Map<string, LinhaRemessa>();
    for (const p of linhas) {
      const assinatura = JSON.stringify([
        norm(p.code),
        norm(p.description),
        Number(p.boxes ?? 0),
        Number(p.pallets ?? 0),
      ]);
      if (!unicas.has(assinatura)) unicas.set(assinatura, p);
    }

    const porCodigo = new Map<string, LinhaRemessa>();
    for (const p of unicas.values()) {
      const chave = norm(p.code) || norm(p.description);
      const anterior = porCodigo.get(chave);
      if (!anterior) {
        porCodigo.set(chave, p);
      } else {
        porCodigo.set(chave, {
          ...anterior,
          boxes: Number(anterior.boxes ?? 0) + Number(p.boxes ?? 0),
          pallets: Number(anterior.pallets ?? 0) + Number(p.pallets ?? 0),
        });
      }
    }
    return [...porCodigo.values()];
  };

  /** Lê volume (em ml) e tipo de gás (CG = com gás, SG = sem gás) de uma descrição. */
  const infoDescricao = (desc: string | null | undefined) => {
    const d = (desc ?? "")
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .toUpperCase();
    let ml: number | null = null;
    const litros = d.match(/(\d+)(?:[.,](\d+))?\s*L\b/);
    if (litros) {
      ml = Math.round(parseFloat(`${litros[1]}.${litros[2] ?? "0"}`) * 1000);
    } else {
      const mililitros = d.match(/\b(\d{2,4})\s*ML\b/);
      if (mililitros) ml = Number(mililitros[1]);
      else {
        const bruto = d.match(/\b(\d{3,4})\b/);
        if (bruto) ml = Number(bruto[1]);
      }
    }
    let gas: "CG" | "SG" | null = null;
    if (/\bSG\b|SEM\s*G|S\/G/.test(d)) gas = "SG";
    else if (/\bCG\b|COM\s*G/.test(d)) gas = "CG";
    return { ml, gas };
  };

  /** Dois produtos são compatíveis se volume e gás não divergem (ignorando o que não se sabe). */
  const compativel = (a: ReturnType<typeof infoDescricao>, b: ReturnType<typeof infoDescricao>) => {
    const volOk = a.ml == null || b.ml == null || a.ml === b.ml;
    const gasOk = a.gas == null || b.gas == null || a.gas === b.gas;
    return volOk && gasOk;
  };

  /** Confere cada código da Remessa contra a descrição enviada e gera aviso se não bater. */
  const conferirCodigos = (numeroCarga: string, linhas: LinhaRemessa[]): string[] => {
    const erros: string[] = [];
    for (const p of linhas) {
      const cadastro = catalog.find((x) => norm(x.code) === norm(p.code));
      if (!cadastro) continue;
      const enviado = infoDescricao(p.description);
      const doCadastro = infoDescricao(cadastro.description);
      if (compativel(enviado, doCadastro)) continue;

      const candidatos = catalog.filter(
        (x) => norm(x.code) !== norm(p.code) && compativel(enviado, infoDescricao(x.description)) &&
          enviado.ml != null && infoDescricao(x.description).ml === enviado.ml,
      );
      const sugestao = candidatos.length === 1 ? ` Confira se o código certo é ${candidatos[0]!.code}.` : "";
      erros.push(
        `Carga ${numeroCarga}: o código ${p.code} está no cadastro como "${cadastro.description}", mas a descrição da Remessa é "${p.description}".${sugestao}`,
      );
    }
    return erros;
  };

  const totalCargas = loads.length;
  let processadas = 0;
  const avançar = () => {
    processadas++;
    opts.onProgress?.(processadas, totalCargas);
  };
  opts.onProgress?.(0, totalCargas);

  for (const l of loads) {
    const destinationCheck = validateLoadDestination(l, clients);
    const validatedClient = destinationCheck.client;
    if (destinationCheck.error || !validatedClient) {
      warnings.push(destinationCheck.error ?? msg("Carga {load_number}: destino não validado. Importação bloqueada.", { "load_number": l.load_number }));
      bloqueadas.push(l.load_number);
      avançar();
      continue;
    }
    const validatedDestination = {
      destination: validatedClient.name,
      destination_code: validatedClient.center_code ?? "",
    };

    const produtosRemessa = consolidarProdutos(l.products);
    const errosCodigo = conferirCodigos(l.load_number, produtosRemessa);
    if (errosCodigo.length) {
      warnings.push(
        ...errosCodigo,
        msg("Carga {load_number} NÃO foi importada: corrija o código na Remessa e importe de novo.", { "load_number": l.load_number }),
      );
      bloqueadas.push(l.load_number);
      avançar();
      continue;
    }

    if (agendaOn && l.dt) {
      const { data: fromAgenda } = await supabase
        .from("cargo_loads").select("id, destination, destination_code")
        .eq("dt", l.dt).eq("source", "agenda").eq("status", "pendente_remessa")
        .is("deleted_at", null).maybeSingle();

      if (fromAgenda) {
        const destinationWarning = agendaDestinationWarning(l, fromAgenda);
        try {
          const { data: previstosData } = await supabase
            .from("cargo_products").select("id, code, boxes")
            .eq("load_id", fromAgenda.id);
          const previstos = previstosData ?? [];

          const avisos: string[] = [];
          let produtosGravados: { load_id: string; code: string; description: string; boxes: number }[] = [];

          if (produtosRemessa.length > 0) {
            for (const prev of previstos) {
              if (!produtosRemessa.some((p) => norm(p.code) === norm(prev.code))) {
                avisos.push(
                  msg("Carga {load_number}: a agenda previa {code} ({formatado} cx), mas a Remessa não trouxe esse produto; ele foi retirado da carga", { "load_number": l.load_number, "code": prev.code, "formatado": Number(prev.boxes ?? 0) }),
                );
              }
            }
            for (const p of produtosRemessa) {
              if (!previstos.some((prev) => norm(prev.code) === norm(p.code))) {
                avisos.push(
                  msg("Carga {load_number}: a Remessa trouxe {code}, que não estava previsto na agenda; gravado o produto da Remessa", { "load_number": l.load_number, "code": p.code }),
                );
              }
            }

            produtosGravados = produtosRemessa.map((p) => {
              const pallets = Number(p.pallets ?? 0);
              const caixasOriginais = Number(p.boxes ?? 0);
              const caixasCalculadas = caixasDe(p.code, pallets, caixasOriginais);

              if (caixasCalculadas !== caixasOriginais) {
                avisos.push(
                  msg("Carga {load_number}: {code} veio com {caixasOriginais} cx, corrigido para {caixasCalculadas} cx ({pallets} pal)", { "load_number": l.load_number, "code": p.code, "caixasOriginais": caixasOriginais, "caixasCalculadas": caixasCalculadas, "pallets": pallets }),
                );
              }

              return {
                load_id: fromAgenda.id,
                code: p.code,
                description: p.description,
                boxes: caixasCalculadas,
              };
            });
          } else {
            avisos.push(
              msg("Carga {load_number}: a Remessa não trouxe produtos; os produtos previstos pela agenda foram retirados da carga", { "load_number": l.load_number }),
            );
          }

          // 1) Apaga os previstos e confere que realmente sumiram.
          const { error: deleteError } = await supabase
            .from("cargo_products")
            .delete()
            .eq("load_id", fromAgenda.id);
          if (deleteError) throw deleteError;

          const { data: sobraram, error: confError } = await supabase
            .from("cargo_products")
            .select("id")
            .eq("load_id", fromAgenda.id);
          if (confError) throw confError;
          if ((sobraram ?? []).length > 0) {
            throw new Error(
              msg("o banco não permitiu apagar os produtos previstos pela agenda (verifique a permissão de DELETE em cargo_products)"),
            );
          }

          // 2) Grava os produtos da Remessa.
          if (produtosGravados.length) {
            const { error: insertError } = await supabase
              .from("cargo_products")
              .insert(produtosGravados);
            if (insertError) throw insertError;
          }

          // 3) Só então vincula a carga.
          const agora = new Date().toISOString();
          const palletsRemessa = produtosRemessa.reduce((n, p) => n + Number(p.pallets ?? 0), 0) || l.pallets;
          const { error: ue } = await supabase.from("cargo_loads").update({
            plate: l.plate || null,
            carrier: l.carrier || null,
            ...(l.origin ? { origin: l.origin } : {}),
            ...validatedDestination,
            pallets: palletsRemessa,
            status: "pendente",
            wait_started_at: agora,
            status_changed_at: agora,
            linked_at: agora,
          }).eq("id", fromAgenda.id);
          if (ue) throw ue;

          warnings.push(...avisos);
          if (destinationWarning) warnings.push(destinationWarning);
          await logEvent(fromAgenda.id, "Carga vinculada à agenda", profile,
            `Transporte ${l.dt} | placa ${l.plate ?? "—"} | ${l.carrier ?? "—"}${destinationWarning ? ` | ${destinationWarning}` : ""}`, "pendente_remessa", "pendente");
          linked++;
        } catch (e) {
          bloqueadas.push(l.load_number);
          warnings.push(
            msg("Carga {load_number} não foi vinculada à agenda: {texto}. Nada foi alterado nela.", { "load_number": l.load_number, "texto": (e as Error).message ?? String(e) }),
          );
        }
        avançar();
        continue;
      }
    }

    const { data: existentes, error: consultaError } = await supabase
      .from("cargo_loads")
      .select("id, dt")
      .eq("load_date", l.load_date)
      .eq("load_number", l.load_number)
      .is("deleted_at", null);
    if (consultaError) throw consultaError;
    const mesmoTransporte = (existentes ?? []).some(
      (row) => norm(row.dt) === norm(l.dt || null),
    );
    if (mesmoTransporte) {
      skipped.push(`${l.load_number}|${l.dt ?? ""}`);
      avançar();
      continue;
    }

    const { data, error } = await supabase.from("cargo_loads").insert({
      load_date: l.load_date, load_number: l.load_number, origin: l.origin,
      destination: validatedDestination.destination, destination_code: validatedDestination.destination_code || null,
      carrier: l.carrier, plate: l.plate, dt: l.dt || null, pallets: l.pallets,
      status: "pendente", source,
    }).select("id").single();
     if (error) {
      if (error.code === "23505") {
        warnings.push(
          msg("Carga {load_number}: o banco bloqueou a inclusão como nova carga. Verifique a restrição de unicidade de cargo_loads, pois pode estar impedindo duas cargas com a mesma data e número, mesmo com Transportes diferentes.", { "load_number": l.load_number }),
        );
        bloqueadas.push(l.load_number);
        avançar();
        continue;
      }
      throw error;
    }
    if (produtosRemessa.length) {
      const { error: pe } = await supabase.from("cargo_products").insert(
        produtosRemessa.map((p) => ({
          code: p.code, description: p.description,
          boxes: caixasDe(p.code, Number(p.pallets ?? 0), p.boxes), load_id: data.id,
        })),
      );
      if (pe) throw pe;
    }
    await logEvent(data.id, "Carga importada", profile,
      `Origem: ${source}${l.warnings.length ? ` | Avisos: ${l.warnings.join("; ")}` : ""}`, undefined, "pendente");
    inserted++;
    avançar();
  }

  return { inserted, linked, skipped, bloqueadas, warnings };
}

export type CatalogRow = Database["public"]["Tables"]["products"]["Row"];
export async function fetchCatalog(): Promise<CatalogRow[]> {
  const { data, error } = await supabase.from("products").select("*").order("code");
  if (error) throw error;
  return data;
}
export async function saveCatalog(
  p: { code: string; description: string; boxes_per_pallet: number; sap_code?: string | null; short_name?: string | null },
  id?: string,
) {
  const { error } = id
    ? await supabase.from("products").update(p).eq("id", id)
    : await supabase.from("products").insert(p);
  if (error) throw error;
}
export async function deleteCatalog(id: string) {
  const { error } = await supabase.from("products").delete().eq("id", id);
  if (error) throw error;
}

export type ContactKind = "to_fixed" | "cc_fixed" | "carrier";
export async function saveContact(c: { kind: ContactKind; email: string; carrier?: string | null }) {
  const name = c.kind === "carrier" ? (c.carrier ?? "").toUpperCase() : c.kind === "to_fixed" ? "Torre" : "Cópia fixa";
  const { error } = await supabase.from("cte_contacts").insert({
    name, kind: c.kind, email: c.email.trim(), carrier: c.kind === "carrier" ? name : null,
  });
  if (error) throw error;
}
export async function deleteContact(id: string) {
  const { error } = await supabase.from("cte_contacts").delete().eq("id", id);
  if (error) throw error;
}

/* ------------------------------------------------------------------ */
/* Histórico de pallets por placa (últimas N cargas)                   */
/* ------------------------------------------------------------------ */

export async function fetchPlateHistory(plate: string, limit = 5) {
  const { data, error } = await supabase.rpc("plate_pallet_history", {
    p_plate: plate,
    p_limit: limit,
  });
  if (error) throw error;
  return (data ?? []) as PlatePalletRow[];
}

/** Histórico de paletes por placa, para o selo de excesso nos cards. */
export async function fetchHistoricoPaletesPorPlaca(
  plates: string[],
): Promise<Record<string, PlatePalletRow[]>> {
  const unicas = [...new Set(plates.filter(Boolean))];
  const linhas = await Promise.all(unicas.map((p) => fetchPlateHistory(p, 50).catch(() => [])));
  return Object.fromEntries(unicas.map((p, i) => [p, linhas[i] ?? []]));
}

export type PlatePalletRow = {
  load_date: string;
  load_number: string;
  pallets: number;
  carrier: string | null;
  boxes_total: number;
  products_count: number;
  vehicle_capacity: number;
};

export async function softDeleteLoad(id: string, deletedBy?: string, reason?: string) {
  const { error } = await supabase.rpc("soft_delete_load", {
    p_load_id: id,
    ...(deletedBy != null ? { p_deleted_by: deletedBy } : {}),
    ...(reason != null ? { p_reason: reason } : {}),
  });
  if (error) throw error;
}

export async function unlinkAgendaLoad(load: CargoLoad, reason?: string) {
  const agora = new Date().toISOString();
  const { error } = await supabase
    .from("cargo_loads")
    .update({
      status: "pendente_remessa",
      plate: null,
      carrier: null,
      linked_at: null,
      plate_original: null,
      dt_original: null,
      product_order: null,
      pallet_order: null,
      invoice_numbers: null,
      has_exit: null,
      corte_reason: null,
      cte_requested_at: null,
      cte_received_at: null,
      finalized_at: null,
      wait_started_at: agora,
      status_changed_at: agora,
    })
    .eq("id", load.id);
  if (error) throw error;
  void logEvent(
    load.id,
    "Carga desvinculada da agenda pela Remessa",
    "remessa",
    reason,
    load.status,
    "pendente_remessa",
  ).catch(() => undefined);
}

export async function restoreLoad(id: string) {
  const { error } = await supabase.rpc("restore_load", { p_load_id: id });
  if (error) throw error;
}

export async function fetchDeletedLoads(): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*")
    .not("deleted_at", "is", null)
    .order("deleted_at", { ascending: false })
    .limit(500);
  if (error) throw error;
  return data as CargoLoad[];
}

/* ------------------------------------------------------------------ */
/* Pendência da virada do dia                                          */
/* ------------------------------------------------------------------ */

/** Status gravado pelo banco quando a carga vira o dia sem finalizar com saída. */
export const PENDENCIA_VIRADA_STATUS = "erro_virada";

/** Cria no banco uma carga de TESTE em pendência da virada (para conferir a placa de atenção). */
export async function criarCargaTeste(): Promise<CargoLoad> {
  const ontem = new Date(Date.now() - 86400000);
  const dataOntem = new Date(ontem.getTime() - ontem.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
  const agora = new Date().toISOString();
  const { data, error } = await supabase
    .from("cargo_loads")
    .insert({
      load_date: dataOntem,
      load_number: `TESTE-PEND-${Date.now().toString().slice(-6)}`,
      origin: "TESTE",
      destination: "Carga de teste",
      destination_code: "TST",
      carrier: "TRANSPORTE TESTE",
      plate: "TST0T00",
      dt: "0000000000",
      pallets: 1,
      status: PENDENCIA_VIRADA_STATUS,
      source: "teste",
      wait_started_at: agora,
      status_changed_at: agora,
    })
    .select("*")
    .single();
  if (error) throw error;
  return data as CargoLoad;
}

/** Apaga definitivamente uma carga de TESTE criada por criarCargaTeste. Nunca apaga cargas reais. */
export async function removerCargaTeste(id: string): Promise<void> {
  const { data: alvo, error: e1 } = await supabase
    .from("cargo_loads")
    .select("id, source")
    .eq("id", id)
    .maybeSingle();
  if (e1) throw e1;
  if (!alvo || alvo.source !== "teste") throw new Error(msg("Só é possível remover cargas de teste."));
  await supabase.from("cargo_products").delete().eq("load_id", id);
  await supabase.from("cargo_history").delete().eq("load_id", id);
  const { error } = await supabase.from("cargo_loads").delete().eq("id", id);
  if (error) throw error;
}


export async function fetchPendenciasVirada(): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*")
    .eq("status", PENDENCIA_VIRADA_STATUS)
    .is("deleted_at", null)
    .order("load_date")
    .order("load_number");
  if (error) throw error;
  return data as CargoLoad[];
}

/** Mantido para não quebrar imports existentes. Prefira fetchPendenciasVirada. */
export const fetchErroVirada = fetchPendenciasVirada;

/** Roda a virada manualmente (o job diário faz o mesmo). */
export async function runVirada(date?: string) {
  const { data, error } = await supabase.rpc("virada_do_dia", { ...(date != null ? { p_date: date } : {}) });
  if (error) throw error;
  return data as number;
}

export interface ArchiveExport {
  id: string; period_start: string; period_end: string; loads_count: number;
  products_count: number; history_count: number; status: string;
  exported_at: string | null; purge_allowed_at: string | null;
  purged_at: string | null; downloaded_at: string | null;
}

export async function fetchArchiveExports(): Promise<ArchiveExport[]> {
  const { data, error } = await supabase
    .from("archive_exports")
    .select("id, period_start, period_end, loads_count, products_count, history_count, status, exported_at, purge_allowed_at, purged_at, downloaded_at")
    .order("period_end", { ascending: false });
  if (error) throw error;
  return data as unknown as ArchiveExport[];
}

export async function fetchPendingArchive() {
  const { data, error } = await supabase
    .from("v_pending_archive")
    .select("*")
    .order("first_date");
  if (error) throw error;
  return data;
}

/** Exporta e compacta um período no arquivo morto virtual. */
export async function archivePeriod(start: string, end: string) {
  const { data, error } = await supabase.rpc("archive_period", { p_start: start, p_end: end });
  if (error) throw error;
  return data as string;
}

/** Só depois de exportado e passada a carência. */
export async function purgeArchived(archiveId: string) {
  const { data, error } = await supabase.rpc("purge_archived", { p_archive_id: archiveId });
  if (error) throw error;
  return data as number;
}

/** Registra que um admin baixou o Excel (o expurgo exige isso + carência). */
export async function markArchiveDownloaded(archiveId: string) {
  const { error } = await (supabase.rpc as unknown as (fn: string, args: object) => Promise<{ error: Error | null }>)(
    "mark_archive_downloaded",
    { p_archive_id: archiveId },
  );
  if (error) throw error;
}

/** Dados completos de um período para montar o Excel do arquivo morto. */
export async function fetchArchivePeriodData(start: string, end: string) {
  const loads: Record<string, unknown>[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await supabase
      .from("cargo_loads")
      .select("*")
      .gte("load_date", start)
      .lte("load_date", end)
      .order("load_date")
      .order("load_number")
      .range(from, from + 999);
    if (error) throw error;
    loads.push(...(data as Record<string, unknown>[]));
    if (data.length < 1000) break;
  }
  const ids = loads.map((l) => String(l["id"]));
  const products: Record<string, unknown>[] = [];
  const history: Record<string, unknown>[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const chunk = ids.slice(i, i + 200);
    const [pr, hi] = await Promise.all([
      supabase.from("cargo_products").select("*").in("load_id", chunk).order("created_at"),
      supabase.from("cargo_history").select("*").in("load_id", chunk).order("created_at"),
    ]);
    if (pr.error) throw pr.error;
    if (hi.error) throw hi.error;
    products.push(...(pr.data as Record<string, unknown>[]));
    history.push(...(hi.data as Record<string, unknown>[]));
  }
  return { loads, products, history };
}

/** O que já pode ser arquivado (mais velho que 6 meses). */
export async function fetchRetentionCutoff(): Promise<string> {
  const { data, error } = await supabase.rpc("retention_cutoff");
  if (error) throw error;
  return data as unknown as string;
}

/* ------------------------------------------------------------------ */
/* Agenda do Faturamento e confirmação da Remessa                      */
/* ------------------------------------------------------------------ */

/** Liga/desliga o fluxo novo. Desligado, o app é o de sempre. */
export async function agendaSyncOn(): Promise<boolean> {
  const { data, error } = await supabase.rpc("agenda_sync_on");
  if (error) throw error;
  return data === true;
}

export async function setSetting(key: string, value: string, by?: string) {
  const { error } = await supabase.rpc("set_setting", {
    p_key: key, p_value: value, ...(by != null ? { p_by: by } : {}),
  });
  if (error) throw error;
}

export async function fetchSettings() {
  const { data, error } = await supabase.from("app_settings").select("*").order("key");
  if (error) throw error;
  return data;
}

/** Log de quem subiu a agenda, quando, e quantas cargas entraram. */
export async function fetchAgendaImports(limit = 30) {
  const { data, error } = await supabase
    .from("agenda_imports")
    .select("*")
    .order("uploaded_at", { ascending: false })
    .limit(limit);
  if (error) throw error;
  return data;
}

export async function importAgenda(
  loads: ParsedAgenda[],
  opts: {
    fileName?: string;
    uploadedBy?: string | undefined;
    loadDate?: string;
    /** Avisa o avanço da importação (quantas já foram gravadas). */
    onProgress?: (done: number, total: number) => void;
  } = {},
) {
  const productsTotal = loads.reduce((n, l) => n + l.products.length, 0);
  let created = 0;
  let matched = 0;
  const warnings: string[] = [];

  const { data: imp, error: ie } = await supabase
    .from("agenda_imports")
    .insert({
      file_name: opts.fileName ?? null,
      load_date: opts.loadDate ?? null,
      uploaded_by: opts.uploadedBy ?? null,
      loads_total: loads.length,
      products_total: productsTotal,
    })
    .select("id")
    .single();
  if (ie) throw ie;

  const total = loads.length;
  let done = 0;
  opts.onProgress?.(0, total);

  // One network round-trip per bounded batch. The RPC keeps loads, products and
  // counters in the same transaction, under the caller's existing RLS policies.
  for (let offset = 0; offset < loads.length; offset += 50) {
    const batch = loads.slice(offset, offset + 50);
    const valid = batch.filter((l) => !!l.dt);
    for (const l of batch) {
      if (!l.dt) warnings.push(msg("Carga {load_number}: sem transporte, não importada", { load_number: l.load_number }));
    }
    if (valid.length) {
      const { data, error } = await supabase.rpc("import_agenda_batch", {
        p_import_id: imp.id,
        p_loads: valid as unknown as Json,
      });
      if (error) throw error;
      const result = z.object({
        created_positions: z.array(z.number().int().min(1).max(valid.length)),
        matched: z.number().int().min(0),
      }).parse(data);
      created += result.created_positions.length;
      matched += result.matched;
      for (const position of result.created_positions) {
        const l = valid[position - 1]!;
        warnings.push(...l.warnings.map((w) => msg("Carga {load_number}: {warning}", { load_number: l.load_number, warning: w })));
      }
    }
    done += batch.length;
    opts.onProgress?.(done, total);
  }

  const { error: summaryError } = await supabase.from("agenda_imports").update({ warnings }).eq("id", imp.id);
  if (summaryError) throw summaryError;

  return { importId: imp.id as string, created, matched, warnings };
}

/** A Remessa confirma: completa placa e transportadora, sem sobrescrever produtos. */
export async function confirmFromRemessa(
  dt: string, plate: string, carrier: string, profile: Profile = "remessa", details?: string,
) {
  const { data, error } = await supabase.rpc("confirm_load_from_remessa", {
    p_dt: dt, p_plate: plate, p_carrier: carrier, p_profile: profile, ...(details != null ? { p_details: details } : {}),
  });
  if (error) throw error;
  return data as string;
}

export async function fetchAguardandoRemessa() {
  const { data, error } = await supabase.from("v_aguardando_remessa").select("*").order("load_date");
  if (error) throw error;
  return data;
}

export async function fetchForaDaAgenda() {
  const { data, error } = await supabase.from("v_fora_da_agenda").select("*").order("load_date", { ascending: false });
  if (error) throw error;
  return data as unknown as CargoLoad[];
}

export async function fetchCargasAlerta() {
  const { data, error } = await supabase.from("v_cargas_alerta").select("*").order("load_date", { ascending: false });
  if (error) throw error;
  return data;
}

export async function matchAgendaByDt(dts: string[]) {
  if (!dts.length) return [];
  const { data, error } = await supabase.rpc("match_agenda_by_dt", { p_dts: dts });
  if (error) throw error;
  return data as { dt: string; load_id: string; confirmed: boolean }[];
}

export async function platePalletAlert(plate: string): Promise<string | null> {
  const { data, error } = await supabase.rpc("plate_pallet_alert", { p_plate: plate });
  if (error) throw error;
  return (data as string | null) ?? null;
}

/* ------------------------------------------------------------------ */
/* Liquidação                                                          */
/* ------------------------------------------------------------------ */

export async function registerLiquidationExport(p: {
  loadIds: string[];
  exportedBy: string;
  mode: string;
  criteria: Record<string, unknown>;
  criteriaLabel: string;
  fileName?: string;
}): Promise<string> {
  const { data, error } = await supabase.rpc("register_liquidation_export", {
    p_load_ids: p.loadIds,
    p_exported_by: p.exportedBy,
    p_mode: p.mode,
    p_criteria: p.criteria as Json,
    p_criteria_label: p.criteriaLabel,
    ...(p.fileName != null ? { p_file_name: p.fileName } : {}),
  });
  if (error) throw error;
  return data as string;
}

/** Confirma em lote. Só o autor da exportação consegue. */
export async function confirmLiquidation(exportId: string, confirmedBy: string): Promise<number> {
  const { data, error } = await supabase.rpc("confirm_liquidation", {
    p_export_id: exportId,
    p_confirmed_by: confirmedBy,
  });
  if (error) throw error;
  return data as number;
}

export async function fetchLiquidationPendings(user: string) {
  const { data, error } = await supabase.rpc("my_liquidation_pendings", { p_user: user });
  if (error) throw error;
  return (data ?? []) as {
    id: string;
    exported_by: string;
    exported_at: string;
    criteria_label: string | null;
    loads_count: number;
    file_name: string | null;
    mine: boolean;
  }[];
}

/** Cargas elegíveis: finalizada, com saída e ainda não liquidada. */
export async function fetchPendentesLiquidacao(): Promise<CargoLoad[]> {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("*")
    .eq("status", "finalizada")
    .not("has_exit", "is", false)
    .is("liquidated_at", null)
    .is("deleted_at", null)
    .order("load_date");
  if (error) throw error;
  return data as CargoLoad[];
}

/** Contas do faturamento que recebem o e-mail de importação. */
export async function importEmails(): Promise<string[]> {
  const { data, error } = await supabase.rpc("import_emails");
  if (error) throw error;
  return (data ?? []) as string[];
}

export async function setImportRecipient(id: string, gets: boolean) {
  const { error } = await supabase.from("cte_contacts").update({ gets_import: gets }).eq("id", id);
  if (error) throw error;
}

export async function fetchMbSemDt() {
  const { data, error } = await supabase
    .from("cargo_loads")
    .select("id, load_date, load_number, plate, carrier, pallets")
    .eq("source", "MB")
    .is("dt", null)
    .is("deleted_at", null)
    .order("load_date");
  if (error) throw error;
  return data;
}

export async function setMbDt(loadId: string, dt: string, by: string) {
  const { error } = await supabase.rpc("set_mb_dt", {
    p_load_id: loadId,
    p_dt: dt,
    p_by: by,
  });
  if (error) throw error;
}

export async function eraseAllLoads(): Promise<{ deleted: number }> {
  // Produtos e histórico primeiro, por garantia (as FKs têm cascade).
  await supabase.from("cargo_products").delete().not("id", "is", null);
  await supabase.from("cargo_history").delete().not("id", "is", null);

  const { data, error } = await supabase
    .from("cargo_loads")
    .delete()
    .not("id", "is", null)
    .select("id");

  if (error) throw error;
  return { deleted: data?.length ?? 0 };
}

/** Exclusão definitiva: apaga a carga, seus produtos e seu histórico do banco. Só o admin, pelo Painel. */
export async function hardDeleteLoad(id: string): Promise<void> {
  const { error } = await supabase.rpc("hard_delete_load", { p_load_id: id });
  if (error) throw error;
}
