import { Check, Lock, Send } from "lucide-react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import {
  cleanDestination,
  excedePaletesHistorico,
  cteTimer,
  dtSuffix,
  findCatalog,
  fmtNum,
  formatElapsed,
  formatPlateLine,
  isAgendaLocked,
  normalizePlate,
  palletsFor,
  sapClipboard,
  statusLabel,
  type CargoLoad,
  type Profile,
} from "@/lib/cargo";
import { fetchCatalog, fetchPlateHistory } from "@/lib/cargo-api";
import { cn } from "@/lib/utils";
import { WaitTimer } from "./WaitTimer";
import { isLiquidated, toneFor } from "./tones";
import { msg } from "@/lib/messages";


export function LoadTile({
  load,
  profile,
  now,
  lockedBy,
  onOpen,
  colored = true,
  showTime = true,
  className,
  paletesAcima,
}: {
  load: CargoLoad;
  profile: Profile;
  now: number;
  lockedBy?: string | undefined;
  onOpen: () => void;
  colored?: boolean;
  /** false enquanto a Remessa não importou a carga: nenhum tempo é mostrado. */
  showTime?: boolean;
  className?: string;
  paletesAcima?: number | null;
}) {
  const fat = profile === "faturamento";
  const { data: plateHistory = [] } = useQuery({
    queryKey: ["plate-history", load.plate, 50],
    queryFn: () => fetchPlateHistory(load.plate!, 50),
    enabled: !!load.plate && paletesAcima === undefined,
  });
  const exceeded = paletesAcima === undefined
    ? excedePaletesHistorico(load.pallets, plateHistory, load)
    : paletesAcima;
  const { data: catalog = [] } = useQuery({ queryKey: ["catalog"], queryFn: fetchCatalog, enabled: fat });
  const dest = fat
    ? [load.destination_code, load.destination].filter(Boolean).join(" ")
    : cleanDestination(load.destination);
  const liquidated = isLiquidated(load);
  const liquidatedAt = (load as { liquidated_at?: string | null }).liquidated_at ?? null;
  const aguardando = isAgendaLocked(load);
  const titulo = aguardando
    ? `${load.dt || "—"} | ${cleanDestination(load.destination) || load.destination_code || "—"}`
    : fat
      ? formatPlateLine(load, profile)
      : `${normalizePlate(load.plate ?? "") || "—"} - ${dtSuffix(load.dt)} | ${load.carrier || "—"}`;
  const finalLabel = liquidated
    ? msg("Liquidada")
    : load.status === "finalizada"
      ? load.has_exit === false
        ? msg("Finalizada | sem saída")
        : msg("Finalizada | com saída")
      : statusLabel(load.status);
  const open = () => {
    if (!lockedBy) onOpen();
  };
  const cte = showTime && load.status === "impressa" ? cteTimer(load) : null;

  return (
    <div
      role="button"
      tabIndex={lockedBy ? -1 : 0}
      aria-disabled={!!lockedBy}
      onClick={open}
      onKeyDown={(e) => {
        if (e.target === e.currentTarget && (e.key === "Enter" || e.key === " ")) {
          e.preventDefault();
          open();
        }
      }}
      title={lockedBy ? msg("Aberta por {lockedBy}", { "lockedBy": lockedBy }) : undefined}
      className={cn(
        "relative w-full cursor-pointer rounded-lg p-3 text-left shadow-sm transition hover:-translate-y-0.5 hover:shadow-md",
        toneFor(load, colored),
        liquidated && "ring-2 ring-current/30",
        lockedBy && "cursor-not-allowed opacity-40 grayscale hover:translate-y-0",
        className,
      )}
    >
      <div className="text-lg font-bold leading-tight tracking-tight">{titulo}</div>
      <div className="mt-1 flex items-center justify-between gap-2 text-xs opacity-80">
        <span>{msg("Carga")}{" "}{load.load_number}</span>
        <span className="flex items-center gap-1 font-semibold uppercase">
          {exceeded != null && (
            <span
              role="img"
              aria-label={msg("Atenção: excede o histórico de {formatado} paletes da placa", { "formatado": fmtNum(exceeded) })}
              title={msg("Maior volume anterior desta placa: {formatado} paletes", { "formatado": fmtNum(exceeded) })}
              className="inline-flex h-4 w-4 items-center justify-center rounded-full bg-tone-corte text-destructive text-xs font-bold"
            >!</span>
          )}
          {finalLabel}
        </span>
      </div>
      {(fat || !aguardando) && <div className="mt-1 truncate text-xs opacity-80">{dest || "—"}</div>}

      {load.observation?.trim() && (
        <div className="mt-1 line-clamp-2 whitespace-pre-line break-words rounded bg-background/40 px-1.5 py-1 text-xs italic">
          {msg("Obs.:")}{" "}{load.observation.trim()}
        </div>
      )}

      {fat && !!load.cargo_products?.length && (
        <ul className="mt-2 space-y-1 border-t border-current/15 pt-2 text-xs">
          {load.cargo_products.map((p, i) => {
            const c = findCatalog(catalog, p.code);
            const sap = c?.sap_code || p.code || "";
            const boxes = Number(p.boxes ?? 0);
            const pallets = c ? palletsFor(boxes, Number(c.boxes_per_pallet)) : 0;
            return (
              <li key={`${p.code}-${i}`} className="flex items-center gap-2">
                <button
                  type="button"
                  title={msg("Copiar código SAP e caixas")}
                  onClick={(e) => {
                    e.stopPropagation();
                    void navigator.clipboard.writeText(sapClipboard(sap, boxes));
                    toast.success(msg("{sap} | {formatado} cxs copiado", { "sap": sap, "formatado": fmtNum(boxes) }), { duration: 1200 });
                  }}
                  className="rounded bg-background/70 px-1.5 py-0.5 font-mono font-semibold ring-1 ring-current/20 hover:bg-background"
                >
                  {sap || "—"}
                </button>
                <span className="min-w-0 flex-1 truncate">{c?.short_name || p.description}</span>
                <span className="font-semibold">{fmtNum(boxes)} {msg("cx")}</span>
                {pallets > 0 && <span className="opacity-80">{fmtNum(pallets)} {msg("pal")}</span>}
              </li>
            );
          })}
        </ul>
      )}

      <div className="mt-2 text-sm font-semibold">{fmtNum(load.pallets)} {msg("paletes")}</div>

      {(load.status === "corte" || load.status === "cancelada") && load.corte_reason && (
        <div
          className={cn(
            "mt-2 rounded px-2 py-1 text-xs font-semibold",
            load.status === "cancelada"
              ? "bg-red-800 text-white ring-1 ring-white/40"
              : "bg-destructive text-destructive-foreground",
          )}
        >
          {load.corte_reason}
        </div>
      )}
      {cte ? (
        <div className="mt-2">
          <span className="inline-flex items-center gap-1 rounded bg-background/70 px-1.5 py-0.5 text-xs font-semibold">
            <Send className="h-3 w-3" />
            {cte.label} {formatElapsed(now - new Date(cte.since).getTime())}
          </span>
        </div>
      ) : (
        showTime &&
        load.status !== "finalizada" &&
        load.status !== "cancelada" && (
          <div className="mt-2">
            <WaitTimer since={load.wait_started_at} now={now} />
          </div>
        )
      )}
      {liquidated && (
        <span className="absolute right-2 top-2 flex items-center gap-1 rounded bg-card/80 px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
          <Check className="h-3 w-3" /> {msg("Liquidada")}{liquidatedAt ? msg(" | {formatado}", { "formatado": new Date(liquidatedAt).toLocaleDateString("pt-BR") }) : ""}
        </span>
      )}
      {lockedBy && (
        <span className="absolute right-2 top-2 flex items-center gap-1 rounded bg-card px-1.5 py-0.5 text-[10px] font-semibold text-foreground">
          <Lock className="h-3 w-3" /> {lockedBy}
        </span>
      )}
    </div>
  );
}