import { supabase } from "@/integrations/supabase/client";
import { mailtoHref } from "@/lib/cargo";
import { msg } from "@/lib/messages";

/** Resolve a conta no momento da ação, sem alterar os grupos ou as etiquetas. */
export async function currentUserMailtoHref(to: string[], cc: string[], subject: string, body: string) {
  const { data, error } = await supabase.auth.getUser();
  if (error || !data.user?.email?.trim()) {
    throw new Error(msg("Sessão expirada. Entre novamente."));
  }
  return mailtoHref(to, cc, subject, body, data.user.email);
}