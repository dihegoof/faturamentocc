import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "sonner";
import { Plus, Trash2 } from "lucide-react";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  buildImportEmail,
  fmtNum,
  isValidPlate,
  normalizePlate,
  palletsFor,
  todayISO,
  type ParsedLoad,
} from "@/lib/cargo";
import { fetchCatalog, fetchClients, importLoads } from "@/lib/cargo-api";
import { fetchEmailGroups, fetchEmailMembers } from "@/lib/email-groups-api";
import { msg } from "@/lib/messages";
import { currentUserMailtoHref } from "@/lib/cargo-email";


type Row = { code: string; boxes: string };

const ORIGIN = "B0AC";

export function ImportMBDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (o: boolean) => void;
}) {
  const qc = useQueryClient();
  const { data: catalog = [] } = useQuery({
    queryKey: ["catalog"],
    queryFn: fetchCatalog,
    enabled: open,
  });
  const { data: clientes = [] } = useQuery({
    queryKey: ["clients"],
    queryFn: fetchClients,
    enabled: open,
  });

  const empty = {
    load_number: "",
    plate: "",
    carrier: "",
    destination: "",
    load_date: todayISO(),
  };

  const [form, setForm] = useState(empty);
  const [rows, setRows] = useState<Row[]>([{ code: "", boxes: "" }]);
  const [saving, setSaving] = useState(false);

  const destino = clientes.find((c) => c.name === form.destination);

  const lines = rows.map((r) => {
    const product = catalog.find((c) => c.code === r.code);
    const boxes = Number(r.boxes) || 0;

    return {
      ...r,
      product,
      boxes,
      pallets: product
        ? palletsFor(boxes, Number(product.boxes_per_pallet))
        : 0,
    };
  });

  const totalBoxes = lines.reduce((sum, line) => sum + line.boxes, 0);
  const totalPallets =
    Math.round(lines.reduce((sum, line) => sum + line.pallets, 0) * 100) / 100;

  const abrirEmailImportacao = async (valid: typeof lines) => {
    try {
      const [groups, members] = await Promise.all([
        fetchEmailGroups(),
        fetchEmailMembers(),
      ]);

      const normalizarNome = (name: string) =>
        name.trim().toLocaleLowerCase("pt-BR");

      const grupoFaturamento = groups.find(
        (group) => normalizarNome(group.name) === "faturamento",
      );
      const grupoRemessa = groups.find(
        (group) => normalizarNome(group.name) === "remessa",
      );

      const to = members
        .filter((member) => member.group_id === grupoFaturamento?.id)
        .map((member) => member.email);

      const cc = members
        .filter((member) => member.group_id === grupoRemessa?.id)
        .map((member) => member.email);

      if (!to.length) {
        toast.warning(
          msg("Nenhum email para faturamento encontrado, contacte um administrador"),
        );
        return;
      }

      const cargaEmail: ParsedLoad = {
        load_date: form.load_date,
        load_number: form.load_number.trim(),
        origin: ORIGIN,
        destination: "MB",
        destination_code: destino?.center_code ?? "",
        carrier: form.carrier,
        plate: normalizePlate(form.plate),
        dt: "",
        pallets: totalPallets,
        products: valid.map((line) => ({
          code: line.product!.code,
          sap_code: line.product!.sap_code ?? line.product!.code,
          description:
            line.product!.short_name || line.product!.description,
          boxes: line.boxes,
          pallets: line.pallets,
        })),
        warnings: [],
      };

      const email = buildImportEmail([cargaEmail]);
      window.location.href = await currentUserMailtoHref(to, cc, email.subject, email.body);
    } catch {
      toast.warning(msg("A carga foi importada, mas não consegui preparar o e-mail"));
    }
  };

  const save = async (): Promise<void> => {
    if (!form.load_number || !form.plate) {
      toast.error(msg("Informe carga e placa"));
      return;
    }

    const valid = lines.filter((line) => line.product && line.boxes > 0);

    if (!valid.length) {
      toast.error(msg("Informe ao menos um produto com caixas"));
      return;
    }

    setSaving(true);

    try {
      const { inserted, skipped, bloqueadas, warnings } = await importLoads(
        [
          {
            ...form,
            origin: ORIGIN,
            destination_code: destino?.center_code ?? "",
            destination: destino?.name ?? form.destination,
            dt: "",
            plate: normalizePlate(form.plate),
            pallets: totalPallets,
            products: valid.map((line) => ({
              code: line.product!.code,
              description:
                line.product!.short_name || line.product!.description,
              boxes: line.boxes,
            })),
            warnings: isValidPlate(form.plate)
              ? []
              : [`Placa fora do padrão: ${normalizePlate(form.plate)}`],
          },
        ],
        "MB",
        "remessa",
      );

      warnings.slice(0, 5).forEach((warning) => toast.warning(warning, { duration: 8000 }));
      if (bloqueadas.length) {
        toast.error(msg("Carga não importada. Corrija o centro e o destino indicados."));
      }

      if (skipped.length) {
        toast.warning(msg("Carga {load_number} já existe nesta data", { "load_number": form.load_number }));
      }

      if (inserted) {
        toast.success(msg("Carga de franquia {load_number} importada com sucesso", { "load_number": form.load_number }));
        qc.invalidateQueries({ queryKey: ["loads"] });

        await abrirEmailImportacao(valid);

        setForm(empty);
        setRows([{ code: "", boxes: "" }]);
        onOpenChange(false);
      }
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90vh] max-w-2xl overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="font-display text-2xl">
            {msg("Importar carga de franquia")}</DialogTitle>
        </DialogHeader>

        <div className="grid grid-cols-2 gap-3 md:grid-cols-3">
          {(
            [
              ["load_number", msg("Nº Carga")],
              ["plate", msg("Placa")],
              ["carrier", msg("Transportadora")],
              ["load_date", msg("Data")],
            ] as const
          ).map(([key, label]) => (
            <div key={key} className="space-y-1">
              <Label htmlFor={`mb-${key}`}>
                {label}
                {(key === "load_number" || key === "plate") && (
                  <span className="text-destructive"> *</span>
                )}
              </Label>
              <Input
                id={`mb-${key}`}
                type={key === "load_date" ? "date" : "text"}
                value={form[key]}
                onChange={(e) =>
                  setForm({ ...form, [key]: e.target.value })
                }
              />
            </div>
          ))}

          <div className="space-y-1">
            <Label htmlFor="mb-destination">
              {msg("Destino")}{" "}<span className="text-destructive">*</span>
            </Label>
            <select
              id="mb-destination"
              value={form.destination}
              onChange={(e) =>
                setForm({ ...form, destination: e.target.value })
              }
              className="h-9 w-full rounded-md border bg-background px-2 text-sm"
            >
              <option value="">{msg("Selecione...")}</option>
              {clientes.map((client) => (
                <option key={client.id} value={client.name}>
                  {client.center_code ? msg("{center_code} - ", { "center_code": client.center_code }) : ""}
                  {client.name}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="overflow-hidden rounded-md border">
          <table className="w-full text-sm">
            <thead className="bg-muted text-left text-xs uppercase text-muted-foreground">
              <tr>
                <th className="p-2">{msg("Produto")}</th>
                <th className="p-2">{msg("Caixas")}</th>
                <th className="p-2 text-right">{msg("Paletes")}</th>
                <th />
              </tr>
            </thead>
            <tbody>
              {lines.map((line, index) => (
                <tr key={index} className="border-t">
                  <td className="p-2">
                    <select
                      aria-label={msg("Produto")}
                      value={line.code}
                      onChange={(e) =>
                        setRows(
                          rows.map((row, rowIndex) =>
                            rowIndex === index
                              ? { ...row, code: e.target.value }
                              : row,
                          ),
                        )
                      }
                      className="h-8 w-full rounded-md border bg-background px-2"
                    >
                      <option value="">{msg("Selecione…")}</option>
                      {catalog.map((product) => (
                        <option key={product.id} value={product.code}>
                          {product.sap_code || product.code}{" "}
                          {product.short_name || product.description}
                        </option>
                      ))}
                    </select>
                  </td>

                  <td className="p-2">
                    <Input
                      type="number"
                      min={0}
                      aria-label={msg("Caixas")}
                      className="h-8 w-28"
                      value={line.boxes || ""}
                      onChange={(e) =>
                        setRows(
                          rows.map((row, rowIndex) =>
                            rowIndex === index
                              ? { ...row, boxes: e.target.value }
                              : row,
                          ),
                        )
                      }
                    />
                  </td>

                  <td className="p-2 text-right font-mono">
                    {line.pallets ? fmtNum(line.pallets) : "—"}
                  </td>

                  <td className="p-2 text-right">
                    <Button
                      size="icon"
                      variant="ghost"
                      aria-label={msg("Remover linha")}
                      onClick={() =>
                        setRows(rows.filter((_, rowIndex) => rowIndex !== index))
                      }
                      disabled={rows.length === 1}
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>
                  </td>
                </tr>
              ))}

              <tr className="border-t bg-muted/50 font-semibold">
                <td className="p-2">
                  <Button
                    size="sm"
                    variant="ghost"
                    onClick={() =>
                      setRows([...rows, { code: "", boxes: "" }])
                    }
                  >
                    <Plus className="h-4 w-4" /> {msg("Produto")}</Button>
                </td>
                <td className="p-2 font-mono">{fmtNum(totalBoxes)} {msg("cx")}</td>
                <td className="p-2 text-right font-mono">
                  {fmtNum(totalPallets)}
                </td>
                <td />
              </tr>
            </tbody>
          </table>
        </div>

        {!clientes.length && (
          <p className="text-xs text-muted-foreground">
            {msg("Nenhum cliente cadastrado. O Painel cadastra os clientes.")}</p>
        )}

        {!catalog.length && (
          <p className="text-xs text-muted-foreground">
            {msg("Nenhum produto cadastrado. O Painel cadastra os produtos.")}</p>
        )}

        <DialogFooter>
          <Button onClick={save} disabled={saving}>
            {saving ? msg("Gravando…") : msg("Gravar carga de franquia")}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}