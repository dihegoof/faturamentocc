import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { RotateCcw, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { LoadTile } from "@/components/cargo/LoadTile";
import { fetchDeletedLoads, hardDeleteLoad, restoreLoad } from "@/lib/cargo-api";
import { statusLabel, type CargoLoad } from "@/lib/cargo";

/** Cabeçalho do dia no mesmo estilo do histórico: "Quinta-Feira, 19/11/2026". */
function dayTitle(iso: string) {
  const d = new Date(iso + "T12:00");
  const wd = d.toLocaleDateString("pt-BR", { weekday: "long" });
  const nice = wd.split("-").map((p) => p.charAt(0).toUpperCase() + p.slice(1)).join("-");
  return `${nice}, ${d.toLocaleDateString("pt-BR")}`;
}

/** Busca em todos os campos úteis da carga. Cada palavra digitada precisa aparecer em algum campo. */
function matchesDeleted(l: CargoLoad, q: string) {
  const saida =
    l.status === "finalizada"
      ? l.has_exit === false
        ? "sem saída sem saida"
        : "com saída com saida"
      : "";
  const hay = [
    l.load_number,
    l.dt,
    l.plate,
    l.carrier,
    l.destination,
    l.destination_code,
    statusLabel(l.status),
    saida,
    l.delete_reason,
    l.deleted_by,
    l.pallets,
  ]
    .filter((v) => v !== null && v !== undefined && v !== "")
    .join(" ")
    .toLowerCase();
  return q
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((t) => hay.includes(t));
}

/** Painel do admin: cargas excluídas, em cards agrupados por dia, com busca e exclusão definitiva. */
export function DeletedLoadsSection() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState("");
  const qc = useQueryClient();

  /** Carga selecionada para exclusão definitiva e os dois passos de confirmação. */
  const [del, setDel] = useState<CargoLoad | null>(null);
  const [delText, setDelText] = useState("");
  const [delCheck, setDelCheck] = useState(false);
  const canDelete = !!del && delText.trim() === String(del.load_number) && delCheck;

  const { data = [], isLoading } = useQuery({
    queryKey: ["deleted-loads"],
    queryFn: fetchDeletedLoads,
    enabled: open,
  });

  const filtered = useMemo(
    () => (q.trim() ? data.filter((l) => matchesDeleted(l, q)) : data),
    [data, q],
  );

  // Agrupa por dia da carga, do mais recente para o mais antigo.
  const days = useMemo(() => {
    const m = new Map<string, CargoLoad[]>();
    for (const l of filtered) m.set(l.load_date, [...(m.get(l.load_date) ?? []), l]);
    return [...m.entries()].sort((a, b) => b[0].localeCompare(a[0]));
  }, [filtered]);

  const cancelDelete = () => {
    setDel(null);
    setDelText("");
    setDelCheck(false);
  };

  const restore = useMutation({
    mutationFn: (id: string) => restoreLoad(id),
    onSuccess: () => {
      toast.success("Carga restaurada com sucesso");
      qc.invalidateQueries({ queryKey: ["deleted-loads"] });
      qc.invalidateQueries({ queryKey: ["loads"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  const hardDelete = useMutation({
    mutationFn: (id: string) => hardDeleteLoad(id),
    onSuccess: () => {
      toast.success(`Carga ${del?.load_number ?? ""} excluída do banco com sucesso`);
      cancelDelete();
      qc.invalidateQueries({ queryKey: ["deleted-loads"] });
      qc.invalidateQueries({ queryKey: ["loads"] });
    },
    onError: (e: Error) => toast.error(e.message),
  });

  return (
    <section className="rounded-xl border bg-card p-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-xl font-bold">Cargas excluídas</h2>
          <p className="text-sm text-muted-foreground">Área restrita do administrador.</p>
        </div>
        <Button size="sm" variant="secondary" onClick={() => setOpen(true)}>
          <Trash2 className="mr-1 size-4" /> Ver cargas excluídas
        </Button>
      </div>

      <Dialog
        open={open}
        onOpenChange={(o) => {
          setOpen(o);
          if (!o) {
            cancelDelete();
            setQ("");
          }
        }}
      >
        <DialogContent className="max-h-[90vh] max-w-6xl overflow-y-auto">
          <DialogHeader>
            <DialogTitle className="font-display text-2xl">
              Cargas excluídas {data.length > 0 && `(${data.length})`}
            </DialogTitle>
          </DialogHeader>

          <div className="space-y-1">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Buscar por carga, DT, placa, transportadora, destino, status, motivo ou usuário"
              className="h-9"
            />
            {q.trim() && (
              <p className="text-xs text-muted-foreground">
                {filtered.length} de {data.length} encontrada(s)
              </p>
            )}
          </div>

          {del && (
            <div className="space-y-3 rounded-md border border-destructive/40 bg-destructive/5 p-3">
              <p className="font-semibold">Excluir carga {del.load_number} definitivamente</p>
              <p className="text-sm text-muted-foreground">
                Esta ação apaga a carga, os produtos e o histórico do banco de dados. Não tem como recuperar depois.
              </p>
              <div className="space-y-1">
                <Label htmlFor="del-confirm-text" className="text-xs">
                  Digite o número da carga ({del.load_number})
                </Label>
                <Input
                  id="del-confirm-text"
                  autoFocus
                  value={delText}
                  onChange={(e) => setDelText(e.target.value)}
                  className="h-9"
                />
              </div>
              <label className="flex items-center gap-2 text-sm">
                <Checkbox checked={delCheck} onCheckedChange={(v) => setDelCheck(v === true)} />
                Entendo que a carga será apagada do banco e não poderá ser recuperada.
              </label>
              <div className="flex flex-wrap justify-end gap-2">
                <Button variant="outline" onClick={cancelDelete} disabled={hardDelete.isPending}>
                  Cancelar
                </Button>
                <Button
                  variant="destructive"
                  disabled={!canDelete || hardDelete.isPending}
                  onClick={() => hardDelete.mutate(del.id)}
                >
                  {hardDelete.isPending ? "Excluindo…" : "Excluir definitivamente"}
                </Button>
              </div>
            </div>
          )}

          {isLoading ? (
            <p className="text-sm text-muted-foreground">Carregando…</p>
          ) : days.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">
              {q.trim() ? "Nenhuma carga encontrada para essa busca." : "Nenhuma carga excluída."}
            </p>
          ) : (
            <div className="space-y-6">
              {days.map(([day, loads]) => (
                <div key={day}>
                  <h3 className="mb-2 font-display text-xl font-bold">{dayTitle(day)}</h3>
                  <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                    {loads.map((l) => (
                      <div key={l.id} className="space-y-1">
                        <LoadTile
                          load={l}
                          profile="faturamento"
                          now={Date.now()}
                          colored={false}
                          onOpen={() => undefined}
                        />
                        <div className="flex items-center justify-between gap-2 px-1 text-xs text-muted-foreground">
                          <span className="truncate">
                            {l.deleted_at ? new Date(l.deleted_at).toLocaleString("pt-BR") : ""}
                            {l.deleted_by ? ` · ${l.deleted_by}` : ""}
                            {l.delete_reason ? ` · ${l.delete_reason}` : ""}
                          </span>
                          <span className="flex shrink-0 gap-1">
                            <Button
                              size="sm"
                              variant="ghost"
                              disabled={restore.isPending || hardDelete.isPending}
                              onClick={() => restore.mutate(l.id)}
                            >
                              <RotateCcw className="mr-1 size-3" /> Restaurar
                            </Button>
                            <Button
                              size="sm"
                              variant="ghost"
                              className="text-destructive hover:text-destructive"
                              disabled={restore.isPending || hardDelete.isPending}
                              onClick={() => {
                                setDel(l);
                                setDelText("");
                                setDelCheck(false);
                              }}
                            >
                              <Trash2 className="mr-1 size-3" /> Excluir do banco
                            </Button>
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </DialogContent>
      </Dialog>
    </section>
  );
}