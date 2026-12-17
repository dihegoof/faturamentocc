import { msg } from "@/lib/messages";
/**
 * Barra de progresso usada nas importações em lote (agenda e remessa por texto).
 * Mantém exatamente o mesmo visual nos dois diálogos.
 */
export function ImportProgress({ done, total }: { done: number; total: number }) {
  const pct = Math.round((done / Math.max(1, total)) * 100);

  return (
    <div className="space-y-3 py-6">
      <div className="flex items-center justify-between text-sm">
        <span className="font-semibold">{msg("Importando cargas…")}</span>
        <span className="text-muted-foreground">
          {done} / {total} - {pct}%
        </span>
      </div>
      <div className="h-3 w-full overflow-hidden rounded-full bg-neutral-200">
        <div
          className="h-full rounded-full bg-emerald-500 transition-all duration-200"
          style={{ width: `${pct}%` }}
          role="progressbar"
          aria-valuenow={pct}
          aria-valuemin={0}
          aria-valuemax={100}
        />
      </div>
      <p className="text-xs text-muted-foreground">
        {msg("Não feche esta janela, aguarde o fim do processo.")}</p>
    </div>
  );
}
