import { supabase } from "@/integrations/supabase/client";
import { msg } from "@/lib/messages";


export const MAX_REPORT = 4000;

export interface FailureReport {
  id: string;
  user_id: string;
  reporter: string;
  route: string | null;
  description: string;
  status: string;
  created_at: string;
  resolved_at: string | null;
  responded_at?: string | null;
  admin_response?: string | null;
}

export async function fetchMyReports(): Promise<FailureReport[]> {
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) return [];
  const { data, error } = await supabase
    .from("failure_reports")
    .select("*")
    .eq("user_id", auth.user.id)
    .order("created_at", { ascending: false });
  if (error) throw error;
  return data as FailureReport[];
}

export async function fetchAllReports(): Promise<FailureReport[]> {
  const { data, error } = await supabase.from("failure_reports").select("*").order("created_at", { ascending: false });
  if (error) throw error;
  return data as FailureReport[];
}

export async function sendReport(description: string, route: string, reporter: string) {
  const text = description.trim();
  if (!text) throw new Error(msg("Descreva a falha antes de enviar."));
  if (text.length > MAX_REPORT) throw new Error(msg("Máximo de {MAX_REPORT} caracteres.", { "MAX_REPORT": MAX_REPORT }));
  const { data: auth } = await supabase.auth.getUser();
  if (!auth.user) throw new Error(msg("Faça login para enviar."));
  const { error } = await supabase
    .from("failure_reports")
    .insert({ user_id: auth.user.id, description: text, route, reporter });
  if (error) throw error;
}

export async function resolveReport(id: string) {
  const { error } = await supabase
    .from("failure_reports")
    .update({ status: "resolvida", resolved_at: new Date().toISOString() })
    .eq("id", id);
  if (error) throw error;
}

export async function deleteReport(id: string) {
  const { data, error } = await supabase
    .from("failure_reports")
    .delete()
    .eq("id", id)
    .select("id");
  if (error) throw error;
  if (!data?.length) throw new Error(msg("Relato não encontrado."));
}


export const fmtDate = (iso: string) => new Date(iso).toLocaleString("pt-BR");
