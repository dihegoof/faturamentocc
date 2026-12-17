import { useMemo, useState } from "react";
import { toast } from "sonner";
import { CalendarDays, Download } from "lucide-react";
import type { DateRange } from "react-day-picker";
import { ptBR } from "date-fns/locale";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Calendar } from "@/components/ui/calendar";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  downloadCSV,
  filterLiquidation,
  liquidationLabel,
  type CargoLoad,
  type LiquidationCriteria,
} from "@/lib/cargo";
import { registerLiquidationExport } from "@/lib/cargo-api";
import { msg } from "@/lib/messages";


type Modo = "pendentes" | "periodo" | "criterio";

const toISODia = (d: Date) => new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
const fromISODia = (iso: string) => new Date(iso + "T12:00");
const br = (iso: string) => `${iso.slice(8, 10)}/${iso.slice(5, 7)}/${iso.slice(0, 4)}`;

export function LiquidationDialog({
  open,
  onOpenChange,
  loads,
  user,
  initialDate,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
  loads: CargoLoad[];
  user: string;
  initialDate?: string;
}) {
  const [modo, setModo] = useState<Modo>("pendentes");
  const [from, setFrom] = useState(initialDate ?? "");
  const [to, setTo] = useState(initialDate ?? "");
  const [periodoAberto, setPeriodoAberto] = useState(false);
  const [productCode, setProductCode] = useState("");
  const [usuario, setUsuario] = useState("");
  const [busy, setBusy] = useState(false);

  const faixa: DateRange | undefined = from
    ? { from: fromISODia(from), to: to ? fromISODia(to) : undefined }
    : undefined;

  const criterios: LiquidationCriteria = useMemo(() => {
    if (modo === "periodo") {
      return {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
      };
    }

    if (modo === "criterio") {
      const codigo = productCode.trim();
      const nomeUsuario = usuario.trim();

      return {
        ...(from ? { from } : {}),
        ...(to ? { to } : {}),
        ...(codigo ? { productCode: codigo } : {}),
        ...(nomeUsuario ? { user: nomeUsuario } : {}),
      };
    }

    return {};
  }, [modo, from, to, productCode, usuario]);

  const elegiveis = useMemo(() => filterLiquidation(loads, criterios), [loads, criterios]);
  const totalPlt = elegiveis.reduce((n, l) => n + Number(l.pallets ?? 0), 0);

  async function exportar() {
    if (!elegiveis.length) {
      toast.info(msg("Nenhuma carga pendente de liquidação com esse critério"));
      return;
    }
    setBusy(true);
    try {
      const label = liquidationLabel(criterios);
      const fileName = `liquidacao_${new Date().toISOString().slice(0, 10)}.csv`;

      downloadCSV(
        fileName,
        elegiveis.map((l) => ({
          Data: l.load_date,
          Carga: l.load_number,
          DT: l.dt,
          Placa: l.plate,
          Transportadora: l.carrier,
          Pallets: l.pallets,
          Finalizada: l.finalized_at
            ? new Date(l.finalized_at).toLocaleString("pt-BR")
            : "",
          "Sigla destino": l.destination_code,
          Destino: l.destination,
          Critério: label,
          Exportado: user,
        })),
      );

      // O arquivo baixado vira uma pendência de validação.
      await registerLiquidationExport({
        loadIds: elegiveis.map((l) => l.id),
        exportedBy: user,
        mode: modo,
        criteria: criterios as Record<string, unknown>,
        criteriaLabel: label,
        fileName,
      });

      toast.success(
        msg("{length} transporte(s) exportado(s), confirme a liquidação", { "length": elegiveis.length }),
      );
      onOpenChange(false);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">{msg("Liquidação")}</DialogTitle>
        </DialogHeader>

        <div className="space-y-3">
          <div className="space-y-1">
            <Label className="text-xs">{msg("Selecione o tipo de exportação:")}</Label>
            <select
              value={modo}
              onChange={(e) => setModo(e.target.value as Modo)}
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            >
              <option value="pendentes">{msg("Todos transportes pendentes de liquidação")}</option>
              <option value="periodo">{msg("Transportes de um período específico")}</option>
              <option value="criterio">{msg("Transportes com critério")}</option>
            </select>
          </div>

          {modo !== "pendentes" && (
            <div className="space-y-1">
              <Label className="text-xs">{msg("Período")}</Label>
              <Popover open={periodoAberto} onOpenChange={setPeriodoAberto}>
                <PopoverTrigger asChild>
                  <Button variant="outline" className="h-9 w-full justify-start text-sm font-normal">
                    <CalendarDays className="mr-2 h-4 w-4" />
                    {from
                      ? msg("{formatado}{opcao}", { "formatado": br(from), "opcao": to && to !== from ? ` até ${br(to)}` : "" })
                      : msg("Data início e fim")}
                  </Button>
                </PopoverTrigger>
                <PopoverContent
                  className="w-auto max-w-[calc(100vw-1.5rem)] p-0"
                  align="start"
                  sideOffset={6}
                  collisionPadding={12}
                >
                  <Calendar
                    mode="range"
                    locale={ptBR}
                    numberOfMonths={2}
                    showOutsideDays={false}
                    selected={faixa}
                    onSelect={(r) => {
                      const ini = r?.from ? toISODia(r.from) : "";
                      const fim = r?.to ? toISODia(r.to) : ini;
                      setFrom(ini);
                      setTo(fim);
                      if (r?.from && r?.to) setPeriodoAberto(false);
                    }}
                  />
                  <div className="flex flex-wrap items-center justify-between gap-2 border-t p-2 text-xs">
                    <span className="text-muted-foreground">
                      {from
                        ? msg("{formatado}{opcao}", { "formatado": br(from), "opcao": to && to !== from ? ` até ${br(to)}` : "" })
                        : msg("Selecione uma data ou intervalo")}
                    </span>
                    <Button
                      size="sm"
                      variant="ghost"
                      className="h-7 text-xs"
                      onClick={() => {
                        setFrom("");
                        setTo("");
                      }}
                    >
                      {msg("Limpar")}</Button>
                  </div>
                </PopoverContent>
              </Popover>
            </div>
          )}

          {modo === "criterio" && (
            <div className="grid gap-3 sm:grid-cols-2">
              <div className="space-y-1">
                <Label className="text-xs">{msg("Produto (SKU)")}</Label>
                <Input
                  value={productCode}
                  onChange={(e) => setProductCode(e.target.value)}
                  placeholder={msg("Ex: 92521")}
                  className="h-9"
                />
              </div>
              <div className="space-y-1">
                <Label className="text-xs">{msg("Faturado por (usuário)")}</Label>
                <Input
                  value={usuario}
                  onChange={(e) => setUsuario(e.target.value)}
                  placeholder={msg("Nome do faturista")}
                  className="h-9"
                />
              </div>
            </div>
          )}

          <div className="rounded-md border bg-muted/40 p-3 text-sm">
            <strong>{elegiveis.length}</strong> {msg("Transporte(s) pendente(s) |")}{" "}{totalPlt} {msg("pallets")}<span className="block text-xs text-muted-foreground">
              {liquidationLabel(criterios)}
            </span>
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={busy}>
            {msg("Cancelar")}</Button>
          <Button onClick={exportar} disabled={busy || !elegiveis.length}>
            <Download className="mr-1 h-4 w-4" />
            {busy ? msg("Exportando…") : msg("Exportar {length} transporte(s)", { "length": elegiveis.length })}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}