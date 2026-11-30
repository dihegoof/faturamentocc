import { carrierMatches } from "@/lib/cargo";
import type { EmailGroup, EmailMember } from "@/lib/email-groups-api";

/** Uma etiqueta do campo Para/Cc: um grupo (resolvido na hora de enviar) ou um e-mail avulso. */
export type RecipientChip =
  | { kind: "group"; key: string; label: string; groupId: string }
  | { kind: "email"; key: string; label: string; email: string };

const groupChip = (g: EmailGroup): RecipientChip => ({
  kind: "group",
  key: `g:${g.id}`,
  label: g.name,
  groupId: g.id,
});

export const isEmail = (v: string) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.trim());

export function emailChip(email: string): RecipientChip {
  const e = email.trim().toLowerCase();
  return { kind: "email", key: `e:${e}`, label: e, email: e };
}

/** Para = Torre + grupo da transportadora. Cc = grupos Remessa e Faturamento. */
export function cteInitialChips(groups: EmailGroup[], loadCarrier?: string | null) {
  const torre = groups.filter((g) => g.name === "Torre");
  const transp = groups.filter((g) => g.kind === "carrier" && carrierMatches(g.name, loadCarrier));
  const internos = groups.filter((g) => g.name === "Remessa" || g.name === "Faturamento");
  return {
    to: [...torre, ...transp].map(groupChip),
    cc: internos.map(groupChip),
  };
}

/** Converte as etiquetas em lista de e-mails, sem repetir. Usa os membros atuais dos grupos. */
export function resolveRecipients(chips: RecipientChip[], members: EmailMember[]): string[] {
  const out = new Set<string>();
  for (const c of chips) {
    if (c.kind === "email") {
      out.add(c.email);
    } else {
      for (const m of members) {
        if (m.group_id === c.groupId) out.add(m.email.trim().toLowerCase());
      }
    }
  }
  return [...out];
}