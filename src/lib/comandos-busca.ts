import { toast } from "sonner";
import { softDeleteLoad } from "./cargo-api";
import type { CargoLoad } from "./cargo";
import { msg } from "@/lib/messages";

/**
 * Comandos digitados na busca de cargas e executados com Enter.
 * Formato: /fat:<comando>:<alvo>[:<motivo com espaços>]
 *   d = excluir a carga pelo transporte (DT)
 * Novos comandos entram aqui, um case por letra.
 */
export async function executarComandoBusca(
  texto: string,
  loads: CargoLoad[],
  deletedBy?: string,
): Promise<boolean> {
  const m = /^\/fat:([a-z]):(\S+?)(?::([\s\S]+))?$/.exec(texto.trim());
  if (!m) return false;
  const [, comando, alvo, motivoBruto] = m;
  const motivo = motivoBruto?.trim() || undefined;

  switch (comando) {
    case "d": {
      const dt = (alvo ?? "").replace(/\D/g, "");
      const achadas = loads.filter((l) => (l.dt ?? "").replace(/\D/g, "") === dt && dt);
      if (!achadas.length) {
        toast.error(msg("Nenhuma carga com esse transporte."));
        return true;
      }
      if (achadas.length > 1) {
        toast.error(
          msg("Mais de uma carga com esse transporte ({length}). Exclua pelo card.", {
            length: achadas.length,
          }),
        );
        return true;
      }
      try {
        await softDeleteLoad(achadas[0]!.id, deletedBy, motivo);
        toast.success(msg("Carga excluída."));
      } catch (e) {
        toast.error(e instanceof Error ? e.message : msg("Não foi possível excluir a carga."));
      }
      return true;
    }
    default:
      return false;
  }
}
