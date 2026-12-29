import { supabase } from "@/integrations/supabase/client";
import { msg } from "@/lib/messages";


export type PerfilDevolucao = "remessa" | "faturamento";
export type StatusDevolucao =
  | "aguardando_validacao"
  | "validada_pendente_entrada"
  | "entrada_realizada";

export const STATUS_DEVOLUCAO: Record<StatusDevolucao, { rotulo: string; classe: string }> = {
aguardando_validacao: { rotulo: msg("Aguardando confirmação de descarga"), classe: "bg-zinc-200 text-zinc-800" },
validada_pendente_entrada: { rotulo: msg("Descarga confirmada, entrada pendente"), classe: "bg-red-100 text-red-900" },
entrada_realizada: { rotulo: msg("Descarga e entrada confirmadas"), classe: "bg-emerald-100 text-emerald-900" },
};

export type DevolucaoLinha = {
  id?: string;
  numero_nfd?: string | number | null;
  numero_nf_referenciada?: string | number | null;
  destino?: string | null;
  sku?: string | null;
  qtd_devolvida?: number | string | null;
  data_chegou?: string | null;
  motivo_devolucao?: string | null;
  obs?: string | null;
  status?: string | null;
  remessa_confirmada_em?: string | null;
  remessa_validada_em?: string | null;
  data_entrada?: string | null;
  entrada_confirmada_em?: string | null;
  created_at?: string | null;
  deleted_at?: string | null;
};

export type ProdutoDevolvido = { sku: string; quantidade: string };

export type DevolucaoCard = {
  chave: string;
  numeroNfd: string;
  nfReferenciada: string;
  destino: string;
  dataChegou: string;
  motivo: string;
  observacao: string;
  status: StatusDevolucao;
  remessaValidadaEm: string | null;
  entradaConfirmadaEm: string | null;
  produtos: ProdutoDevolvido[];
};

type DbError = { message: string } | null;

export type DevolucoesDb = {
  from: (table: "devolucoes") => {
    select: (columns: "*") => {
      order: (
        column: "data_chegou",
        options: { ascending: false },
      ) => PromiseLike<{ data: unknown; error: DbError }>;
    };
    update: (values: Record<string, unknown>) => {
      eq: (column: "numero_nfd", value: string) => PromiseLike<{ error: DbError }>;
    };
  };
};

export const db = supabase as unknown as DevolucoesDb;

/** Converte status antigos (de versões anteriores do app) para os novos. */
const normalizarStatus = (valor: string | null | undefined): StatusDevolucao => {
  if (valor === "validada_pendente_entrada" || valor === "entrada_realizada") return valor;
  if (valor === "pendente_entrada") return "validada_pendente_entrada";
  if (valor === "finalizada") return "entrada_realizada";
  return "aguardando_validacao";
};

export function normalizar(valor: unknown): string {
  return String(valor ?? "")
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLocaleLowerCase("pt-BR")
    .replace(/[^a-z0-9]/g, "");
}

export function formatarData(valor: string): string {
  if (!valor) return "—";
  const [ano, mes, dia] = valor.slice(0, 10).split("-");
  return ano && mes && dia ? `${dia}/${mes}/${ano}` : valor;
}

export function formatarDataHora(valor: string | null): string {
  if (!valor) return "—";
  return new Date(valor).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short" });
}

/** Entrada confirmada + 1 mês: data em que a devolução sai do sistema. */
export function dataSaidaDoSistema(entradaIso: string | null): string | null {
  if (!entradaIso) return null;
  const data = new Date(entradaIso);
  data.setMonth(data.getMonth() + 1);
  return data.toLocaleDateString("pt-BR");
}

function formatarQuantidade(valor: number | string | null | undefined): string {
  if (valor === null || valor === undefined || valor === "") return "—";
  const numero = Number(valor);
  return Number.isFinite(numero)
    ? numero.toLocaleString("pt-BR", { maximumFractionDigits: 2 })
    : String(valor);
}

/** Linhas excluídas (deleted_at preenchido) não aparecem nas listas. */
export function agruparDevolucoes(linhas: DevolucaoLinha[]): DevolucaoCard[] {
  const grupos = new Map<string, DevolucaoCard>();

  linhas
    .filter((linha) => !linha.deleted_at)
    .forEach((linha, indice) => {
      const numeroNfd = String(linha.numero_nfd ?? "").trim();
      const chave = numeroNfd || String(linha.id ?? `sem-nfd-${indice}`);

      let grupo = grupos.get(chave);
      if (!grupo) {
        grupo = {
          chave,
          numeroNfd,
          nfReferenciada: String(linha.numero_nf_referenciada ?? "").trim(),
          destino: String(linha.destino ?? "").trim(),
          dataChegou: String(linha.data_chegou ?? "").trim(),
          motivo: String(linha.motivo_devolucao ?? "").trim(),
          observacao: String(linha.obs ?? "").trim(),
          status: normalizarStatus(linha.status),
          remessaValidadaEm: linha.remessa_confirmada_em ?? linha.remessa_validada_em ?? null,
          entradaConfirmadaEm: linha.data_entrada ?? linha.entrada_confirmada_em ?? null,
          produtos: [],
        };
        grupos.set(chave, grupo);
      }

      const sku = String(linha.sku ?? "").trim();
      if (sku || (linha.qtd_devolvida !== null && linha.qtd_devolvida !== undefined)) {
        grupo.produtos.push({ sku, quantidade: formatarQuantidade(linha.qtd_devolvida) });
      }
    });

  return [...grupos.values()].sort((a, b) => b.dataChegou.localeCompare(a.dataChegou));
}

export function correspondeBusca(devolucao: DevolucaoCard, busca: string): boolean {
  const termo = normalizar(busca);
  if (!termo) return true;

  const campos = [
    devolucao.numeroNfd,
    devolucao.nfReferenciada,
    devolucao.destino,
    devolucao.dataChegou,
    devolucao.motivo,
    devolucao.observacao,
    STATUS_DEVOLUCAO[devolucao.status].rotulo,
    ...devolucao.produtos.flatMap((produto) => [produto.sku, produto.quantidade]),
  ];

  return campos.some((campo) => normalizar(campo).includes(termo));
}

/** Id do usuário logado: o trigger exige que bata com remessa_confirmada_por / entrada_registrada_por. */
export async function usuarioAtualId(): Promise<string> {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user) throw new Error(msg("Sessão expirada. Entre de novo para continuar."));
  return data.user.id;
}

/** Atualiza todas as linhas (produtos) de uma NFD. */
export async function atualizarDevolucao(numeroNfd: string, valores: Record<string, unknown>) {
  const { error } = await db.from("devolucoes").update(valores).eq("numero_nfd", numeroNfd);
  if (error) throw new Error(error.message);
}
