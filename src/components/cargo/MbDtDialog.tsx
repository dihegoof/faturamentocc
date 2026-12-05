import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { AlertCircle } from "lucide-react";
import { Dialog, DialogPortal, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import * as DialogPrimitive from "@radix-ui/react-dialog";
import { X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { setMbDt } from "@/lib/cargo-api";
import type { CargoLoad } from "@/lib/cargo";

export function MbDtDialog({
  load,
  user,
  onClose,
}: {
  load: CargoLoad | null;
  user: string;
  onClose: () => void;
}) {
  const qc = useQueryClient();
  const [dt, setDt] = useState("");
  const [busy, setBusy] = useState(false);

  const salvar = async () => {
    if (!load) return;
    const limpo = dt.replace(/\D/g, "");
    if (!limpo) {
      toast.error("Por favor, infomar transporte da carga");
      return;
    }
    setBusy(true);
    try {
      await setMbDt(load.id, limpo, user);
      toast.success(`Transporte ${limpo} já foi informado para carga ${load.load_number}`);
      qc.invalidateQueries({ queryKey: ["loads"] });
      qc.invalidateQueries({ queryKey: ["load-detail", load.id] });
      setDt("");
      onClose();
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog open={!!load} onOpenChange={(o) => { if (!o) onClose(); }}>
      {}
      <DialogPortal>
        {}
        <div className="pointer-events-none fixed inset-0 z-[290] bg-black/60" aria-hidden="true" />
        <DialogPrimitive.Content
          onOpenAutoFocus={(e) => e.preventDefault()}
          onInteractOutside={(e) => e.preventDefault()}
          className="fixed left-[50%] top-[50%] z-[300] grid w-full max-w-md translate-x-[-50%] translate-y-[-50%] gap-4 border bg-background p-6 shadow-lg duration-200 data-[state=open]:animate-in data-[state=closed]:animate-out sm:rounded-lg"
        >
          <DialogPrimitive.Close className="absolute right-4 top-4 rounded-sm opacity-70 transition-opacity hover:opacity-100">
            <X className="h-4 w-4" />
            <span className="sr-only">Fechar</span>
          </DialogPrimitive.Close>
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">Informar transporte</DialogTitle>
        </DialogHeader>

        <p className="text-sm text-muted-foreground">
          A carga <strong>{load?.load_number}</strong>
          {load?.plate ? ` | ${load.plate}` : ""} é franquia MB, necessário
          inserção de um número de transporte:
        </p>

        <div className="space-y-1">
          <Label htmlFor="mb-dt" className="text-xs">
            Transporte <span className="text-destructive">*</span>
          </Label>
          <Input
            id="mb-dt"
            value={dt}
            onChange={(e) => setDt(e.target.value)}
            onKeyDown={(e) => { if (e.key === "Enter") void salvar(); }}
            placeholder=""
            className="h-9 font-mono"
          />
        </div>

        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
          O transporte é o meio de indentificação da carga porém pode ser alterado
        </p>

          <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
            <Button variant="outline" onClick={onClose} disabled={busy}>Depois</Button>
            <Button onClick={salvar} disabled={busy || !dt.trim()}>
              {busy ? "Gravando…" : "Informar transporte "}
            </Button>
          </div>
        </DialogPrimitive.Content>
      </DialogPortal>
    </Dialog>
  );
}
