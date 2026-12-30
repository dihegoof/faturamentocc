import { useState } from "react";
import { Download } from "lucide-react";
import { toast } from "sonner";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { baixarCapaCanhotos, type DadosCapaCanhotos } from "@/lib/capa-canhotos";
import { msg } from "@/lib/messages";

/** Pergunta, logo após importar a agenda, se baixa a capa de canhotos do dia. */
export function CapaCanhotosDialog({
  dados,
  onClose,
}: {
  dados: DadosCapaCanhotos | null;
  onClose: () => void;
}) {
  const [baixando, setBaixando] = useState(false);

  async function baixar() {
    if (!dados) return;
    setBaixando(true);
    try {
      await baixarCapaCanhotos(dados);
      toast.success(msg("Capa de canhotos baixada."));
      onClose();
    } catch {
      toast.error(msg("Não foi possível gerar a capa de canhotos."));
    } finally {
      setBaixando(false);
    }
  }

  return (
    <Dialog open={!!dados} onOpenChange={(aberto) => !aberto && onClose()}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {msg("Capa de canhotos")}
          </DialogTitle>
        </DialogHeader>
        {dados && (
          <p className="text-sm text-muted-foreground">
            {msg("Agenda importada. Baixar a capa de canhotos de {data}, transportes {tpInicial} a {tpFinal}?", {
              data: dados.data,
              tpInicial: dados.tpInicial,
              tpFinal: dados.tpFinal,
            })}
          </p>
        )}
        <DialogFooter>
          <Button type="button" variant="outline" onClick={onClose} disabled={baixando}>
            {msg("Agora não")}
          </Button>
          <Button type="button" onClick={() => void baixar()} disabled={baixando}>
            <Download className="mr-1 h-4 w-4" />
            {baixando ? msg("Gerando…") : msg("Baixar capa")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** Data da agenda + primeiro e último transporte, na ordem do arquivo. */
export function dadosCapaDaAgenda(
  loads: { load_date: string; dt: string }[],
): DadosCapaCanhotos | null {
  const comDt = loads.filter((l) => l.dt);
  if (!comDt.length) return null;
  const [ano, mes, dia] = comDt[0]!.load_date.split("-");
  return {
    data: ano && mes && dia ? `${dia}/${mes}/${ano}` : comDt[0]!.load_date,
    tpInicial: comDt[0]!.dt,
    tpFinal: comDt[comDt.length - 1]!.dt,
  };
}
