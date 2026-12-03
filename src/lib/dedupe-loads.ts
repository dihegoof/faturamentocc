import type { CargoLoad } from "@/lib/cargo";

/** Remove cargas repetidas (mesmo id), mantendo a primeira ocorrência e a ordem original. */
export function uniqueLoads<T extends Pick<CargoLoad, "id">>(loads: T[]): T[] {
  const vistos = new Set<string>();
  return loads.filter((l) => {
    if (vistos.has(l.id)) return false;
    vistos.add(l.id);
    return true;
  });
}

/** Tira do histórico as cargas que já estão nos resultados da busca. */
export function historicoSemResultados<T extends Pick<CargoLoad, "id">>(
  historico: T[],
  resultados: T[],
): T[] {
  const ids = new Set(resultados.map((l) => l.id));
  return historico.filter((l) => !ids.has(l.id));
}