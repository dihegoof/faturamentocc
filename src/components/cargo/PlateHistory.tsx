import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { SimplePager } from "./Pagination";
import { fetchPlateHistory } from "@/lib/cargo-api";
import { normalizePlate, fmtNum } from "@/lib/cargo";
import { msg } from "@/lib/messages";


export function PlateHistory({ plate, limit = 5 }: { plate: string; limit?: number }) {
  const [page, setPage] = useState(1);
  const { data: rows = [], isLoading, isError } = useQuery({
    queryKey: ["plate-history", plate, limit],
    queryFn: () => fetchPlateHistory(plate, limit),
    enabled: !!plate,
  });

  if (!plate) return null;
  if (isLoading) return <p className="text-sm text-muted-foreground">{msg("Carregando histórico…")}</p>;
  if (isError) return <p className="text-sm text-destructive">{msg("Não foi possível carregar o histórico. Feche e tente novamente.")}</p>;
  if (!rows.length) return <p className="text-sm text-muted-foreground">{msg("Sem cargas anteriores para esta placa.")}</p>;

  const ordered = [...rows].sort((a, b) => b.load_date.localeCompare(a.load_date));
  return (
    <div className="space-y-3">
      <p className="text-xs text-muted-foreground">{msg("Últimas")}{" "}{limit} {msg("cargas da placa")}</p>
      {ordered.slice((page - 1) * 5, page * 5).map((row) => (
        <div key={`${row.load_date}-${row.load_number}`} className="rounded-md border bg-card p-3">
          <p className="mb-1 text-xs text-muted-foreground">
            {new Date(row.load_date + "T12:00:00").toLocaleDateString("pt-BR")}
          </p>
          <div className="flex items-center justify-between gap-2 text-sm font-semibold">
            <span className="font-mono">{normalizePlate(plate)}</span>
            <span>{fmtNum(row.pallets)} {msg("paletes")}</span>
          </div>
        </div>
      ))}

      <SimplePager
  page={Math.min(page, Math.max(1, Math.ceil(ordered.length / 5)))}
  totalPages={Math.ceil(ordered.length / 5)}
  onPage={setPage}
/>
      
    </div>
  );
}
