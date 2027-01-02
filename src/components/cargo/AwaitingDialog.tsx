import { useState } from "react";
import { BookOpen } from "lucide-react";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { LoadTile } from "@/components/cargo/LoadTile";
import { LoadModal } from "@/components/cargo/LoadModal";
import { SimplePager } from "@/components/cargo/Pagination";
import { cn } from "@/lib/utils";
import { sortByReadiness, todayISO, type CargoLoad, type Profile } from "@/lib/cargo";
import { msg } from "@/lib/messages";

export function AwaitingButton({
  loads,
  onOpen,
}: {
  loads: CargoLoad[];
  onOpen: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onOpen}
      aria-label={msg("Cargas aguardando Remessa")}
      title={msg("Cargas aguardando Remessa")}
      className={cn(
        "relative grid h-8 w-8 place-items-center rounded-md border bg-card transition hover:bg-muted",
        loads.length > 0 && "border-primary text-primary",
      )}
    >
      <BookOpen className="h-4 w-4" />
      {loads.length > 0 && (
        <span className="absolute -right-1 -top-1 grid h-4 w-4 place-items-center rounded-full bg-primary text-[10px] font-bold text-primary-foreground">
          {loads.length}
        </span>
      )}
    </button>
  );
}

const POR_PAGINA = 9;

export function AwaitingDialog({
  open,
  onOpenChange,
  loads,
  now,
  profile = "faturamento",
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  loads: CargoLoad[];
  now: number;
  profile?: Profile;
}) {
  const [pagina, setPagina] = useState(1);
  const [observando, setObservando] = useState<CargoLoad | null>(null);
  const ordenadas = sortByReadiness(loads, todayISO());
  const totalPaginas = Math.max(1, Math.ceil(ordenadas.length / POR_PAGINA));
  const paginaAtual = Math.min(pagina, totalPaginas);
  const visiveis = ordenadas.slice((paginaAtual - 1) * POR_PAGINA, paginaAtual * POR_PAGINA);

  return (
    <>
      <Dialog
        open={open}
        onOpenChange={(o) => {
          // Com o modal da carga aberto por cima, clique fora fecha só ele.
          if (!o && observando) return;
          onOpenChange(o);
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              {msg("Aguardando Remessa")}{" "}{loads.length > 0 && `(${loads.length})`}
            </DialogTitle>
          </DialogHeader>

          <p className="text-sm text-muted-foreground">
            {msg("Cargas futuras incluidas a partir de uma agenda de programação, serão exibidas aqui")}</p>

          {ordenadas.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {msg("Nenhum dado disponível")}</p>
          ) : (
            <>
              <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                {visiveis.map((l) => (
                  <LoadTile
                    key={l.id}
                    load={l}
                    profile={profile}
                    now={now}
                    colored
                    showTime={false}
                    onOpen={() => setObservando(l)}
                    className="opacity-90"
                  />
                ))}
              </div>
              <SimplePager page={paginaAtual} totalPages={totalPaginas} onPage={setPagina} />
            </>
          )}
        </DialogContent>
      </Dialog>
      <LoadModal
        load={observando}
        onClose={() => setObservando(null)}
        profile={profile}
        readOnly
        canCancel={profile === "faturamento"}
      />
    </>
  );
}
