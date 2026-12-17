import { useMemo } from "react";
import { AlertTriangle } from "lucide-react";
import type { CargoLoad } from "@/lib/cargo";
import { diffAgendaProducts } from "@/lib/cargo";
import { msg } from "@/lib/messages";


export interface RemessaMatch {
  matched: { load: CargoLoad; diff: string[]; palletAlert: string | null }[];
  outside: CargoLoad[];
}

export function RemessaReview({ result }: { result: RemessaMatch }) {
  const alerts = useMemo(() => result.matched.filter((m) => m.diff.length || m.palletAlert), [result]);

  return (
    <div className="space-y-3 text-sm">
      <p>
        <strong>{result.matched.length}</strong> {msg("carga(s) casaram com a agenda")}{result.outside.length > 0 && <> | <strong>{result.outside.length}</strong> {msg("não estava(m) na agenda")}</>}
      </p>

      {alerts.length > 0 && (
        <div className="rounded-md border border-amber-400/50 bg-amber-50 p-3 text-amber-900">
          <div className="mb-1 flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4" /> {msg("Divergências e avisos de pallets")}</div>
          <ul className="list-disc space-y-1 pl-5">
            {alerts.map((m) => (
              <li key={m.load.id}>
                {msg("Carga")}{" "}{m.load.load_number}
                {m.palletAlert ? msg(" | {palletAlert}", { "palletAlert": m.palletAlert }) : ""}
                {m.diff.length > 0 && <> | {m.diff.join("; ")}</>}
              </li>
            ))}
          </ul>
        </div>
      )}

      {result.outside.length > 0 && (
        <div className="rounded-md border border-orange-300 bg-orange-50 p-3 text-orange-900">
          <div className="mb-1 font-semibold">{msg("Cargas fora da agenda")}</div>
          <ul className="list-disc space-y-1 pl-5">
            {result.outside.map((l) => (
              <li key={l.id}>
                {msg("Carga")}{" "}{l.load_number} {msg("| Transporte")}{" "}{l.dt ?? "—"} | {l.plate ?? msg("sem placa")}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs">
            {msg("Essa será criada com identificação de alerta")}</p>
        </div>
      )}
    </div>
  );
}

export { diffAgendaProducts };
