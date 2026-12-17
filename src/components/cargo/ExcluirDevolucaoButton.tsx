import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { msg } from "@/lib/messages";


type Props = {
  numeroNfd: string;
  onExcluida?: () => void;
};

export function ExcluirDevolucaoButton({ numeroNfd, onExcluida }: Props) {
  const queryClient = useQueryClient();
  const [confirmando, setConfirmando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [salvando, setSalvando] = useState(false);

  const excluir = async () => {
    if (!motivo.trim()) {
      toast.warning(msg("Informe o motivo da exclusão."));
      return;
    }

    setSalvando(true);
    try {
      const { data: sessao } = await supabase.auth.getUser();
      const usuarioId = sessao.user?.id;
      if (!usuarioId) throw new Error(msg("Sessão expirada. Entre novamente."));

      const { data: existentes, error: erroBusca } = await supabase
        .from("devolucoes")
        .select("id")
        .eq("numero_nfd", numeroNfd)
        .is("deleted_at", null);

      if (erroBusca) throw new Error(erroBusca.message);
      if (!existentes.length) {
        throw new Error(msg("Nenhuma devolução ativa foi encontrada. Atualize a lista e tente novamente."));
      }

      const { error } = await supabase
        .from("devolucoes")
        .update({
          deleted_at: new Date().toISOString(),
          deleted_by: usuarioId,
          delete_reason: motivo.trim(),
        })
        .eq("numero_nfd", numeroNfd)
        .is("deleted_at", null);

      if (error) throw new Error(error.message);

      await queryClient.invalidateQueries({ queryKey: ["devolucoes"] });
      toast.success(msg("Devolução {numeroNfd} excluída.", { "numeroNfd": numeroNfd }));
      setConfirmando(false);
      setMotivo("");
      onExcluida?.();
    } catch (erro) {
      toast.error((erro as Error).message || msg("Não foi possível excluir a devolução."));
    } finally {
      setSalvando(false);
    }
  };

  if (!confirmando) {
    return (
      <Button variant="destructive" size="sm" onClick={() => setConfirmando(true)}>
        <Trash2 className="mr-2 h-4 w-4" />
        {msg("Excluir devolução")}</Button>
    );
  }

  return (
    <div className="w-full space-y-2 rounded-md border border-destructive/40 p-3">
      <Label htmlFor="dev-motivo-exclusao">{msg("Motivo da exclusão")}</Label>
      <Input
        id="dev-motivo-exclusao"
        value={motivo}
        onChange={(e) => setMotivo(e.target.value)}
        placeholder={msg("Ex.: NFD lançada em duplicidade")}
      />
      <div className="flex justify-end gap-2">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setConfirmando(false)}
          disabled={salvando}
        >
          {msg("Cancelar")}</Button>
        <Button
          variant="destructive"
          size="sm"
          onClick={() => void excluir()}
          disabled={salvando}
        >
          {salvando ? msg("Excluindo…") : msg("Confirmar exclusão da {numeroNfd}", { "numeroNfd": numeroNfd })}
        </Button>
      </div>
    </div>
  );
}