import { useMemo, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { Plus, X, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  createCarrierGroup,
  deleteCarrierGroup,
  addGroupMember,
  fetchEmailGroups,
  fetchEmailMembers,
  removeGroupMember,
  setGroupReceivesImport,
  type EmailGroup,
} from "@/lib/email-groups-api";
import { msg } from "@/lib/messages";


const ORDEM_FIXOS = ["Torre", "Faturamento", "Remessa", "Abastecimento"];

function ordenar(a: EmailGroup, b: EmailGroup) {
  if (a.kind !== b.kind) return a.kind === "fixed" ? -1 : 1;
  if (a.kind === "fixed") return ORDEM_FIXOS.indexOf(a.name) - ORDEM_FIXOS.indexOf(b.name);
  return a.name.localeCompare(b.name, "pt-BR");
}

/** Grupos de e-mail: fixos e um por transportadora. */
export function ContactsSection() {
  const qc = useQueryClient();
  const { data: groups = [] } = useQuery({ queryKey: ["email-groups"], queryFn: fetchEmailGroups });
  const { data: members = [] } = useQuery({ queryKey: ["email-group-members"], queryFn: fetchEmailMembers });

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [email, setEmail] = useState("");
  const [novaTransportadora, setNovaTransportadora] = useState("");

  const ordenados = useMemo(() => [...groups].sort(ordenar), [groups]);
  const selected = ordenados.find((g) => g.id === selectedId) ?? ordenados[0] ?? null;

  const contagem = useMemo(() => {
    const m = new Map<string, number>();
    for (const x of members) m.set(x.group_id, (m.get(x.group_id) ?? 0) + 1);
    return m;
  }, [members]);

  const emailsDoGrupo = useMemo(
    () => (selected ? members.filter((m) => m.group_id === selected.id) : []),
    [members, selected],
  );

  const run = async (fn: () => Promise<void>) => {
    try {
      await fn();
      await Promise.all([
        qc.invalidateQueries({ queryKey: ["email-groups"] }),
        qc.invalidateQueries({ queryKey: ["email-group-members"] }),
      ]);
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const emailValido = email.trim().includes("@");

  return (
    <section className="space-y-3 rounded-lg border p-4">
      <div>
        <h2 className="font-display text-xl font-bold">{msg("Grupos de e-mail")}</h2>
        <p className="text-xs text-muted-foreground">
          {msg("Os modais usam os grupos. Quando a Torre trocar um endereço, basta ajustar aqui.")}</p>
      </div>

      <div className="grid gap-3 md:grid-cols-[200px_1fr]">
        {/* Lista compacta de grupos */}
        <div className="flex flex-col gap-2">
          <div className="max-h-64 overflow-y-auto rounded-md border">
            {ordenados.map((g) => (
              <button
                key={g.id}
                type="button"
                onClick={() => setSelectedId(g.id)}
                className={`flex w-full items-center justify-between px-2 py-1 text-left text-xs ${
                  selected?.id === g.id ? "bg-muted font-semibold" : "hover:bg-muted/50"
                }`}
              >
                <span className="truncate">{g.name}</span>
                <span className="ml-2 text-muted-foreground">{contagem.get(g.id) ?? 0}</span>
              </button>
            ))}
          </div>

          <div className="flex gap-1">
            <Input
              placeholder={msg("Nova transportadora")}
              value={novaTransportadora}
              onChange={(e) => setNovaTransportadora(e.target.value)}
              className="h-8 text-xs"
            />
            <Button
              size="sm"
              className="h-8 px-2"
              disabled={!novaTransportadora.trim()}
              onClick={() =>
                void run(async () => {
                  await createCarrierGroup(novaTransportadora);
                  setNovaTransportadora("");
                })
              }
            >
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Grupo selecionado */}
        {selected ? (
          <div className="space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-bold">{selected.name}</h3>
                <p className="text-xs text-muted-foreground">
                  {selected.kind === "fixed" ? msg("Grupo fixo") : msg("Grupo de transportadora")} | {emailsDoGrupo.length} {msg("e-mail(s)")}</p>
              </div>
              {selected.kind === "carrier" && (
                <Button
                  size="sm"
                  variant="ghost"
                  onClick={() => {
                    if (!window.confirm(msg("Excluir o grupo {name} e todos os seus e-mails?", { "name": selected.name }))) return;
                    void run(async () => {
                      await deleteCarrierGroup(selected.id);
                      setSelectedId(null);
                    });
                  }}
                >
                  <Trash2 className="mr-1 h-4 w-4" /> {msg("Excluir grupo")}</Button>
              )}
            </div>

            <label className="flex items-center gap-2 text-xs">
              <input
                type="checkbox"
                checked={selected.receives_import}
                onChange={(e) => void run(() => setGroupReceivesImport(selected.id, e.target.checked))}
              />
              {msg("Recebe o e-mail de importação da Remessa")}</label>

            <div className="flex gap-2">
              <Input
                placeholder={msg("E-mail")}
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="h-8 max-w-xs text-xs"
                onKeyDown={(e) => {
                  if (e.key === "Enter" && emailValido) {
                    void run(async () => {
                      await addGroupMember(selected.id, email);
                      setEmail("");
                    });
                  }
                }}
              />
              <Button
                size="sm"
                disabled={!emailValido}
                onClick={() =>
                  void run(async () => {
                    await addGroupMember(selected.id, email);
                    setEmail("");
                  })
                }
              >
                <Plus className="h-4 w-4" /> {msg("Adicionar")}</Button>
            </div>

            <div className="max-h-40 overflow-y-auto rounded-md border p-2">
              {emailsDoGrupo.length === 0 ? (
                <p className="py-1 text-center text-xs text-muted-foreground">{msg("Nenhum e-mail neste grupo.")}</p>
              ) : (
                <div className="flex flex-wrap gap-1">
                  {emailsDoGrupo.map((m) => (
                    <span key={m.id} className="flex items-center gap-1 rounded bg-muted px-1.5 py-0.5 text-xs">
                      {m.email}
                      <button
                        type="button"
                        aria-label={msg("Remover {email}", { "email": m.email })}
                        onClick={() => void run(() => removeGroupMember(m.id))}
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          </div>
        ) : (
          <p className="text-xs text-muted-foreground">{msg("Nenhum grupo cadastrado.")}</p>
        )}
      </div>
    </section>
  );
}