import { supabase } from "@/integrations/supabase/client";

export type EmailGroup = {
  id: string;
  name: string;
  kind: "fixed" | "carrier";
  receives_import: boolean;
};

export type EmailMember = {
  id: string;
  group_id: string;
  email: string;
};

export async function fetchEmailGroups(): Promise<EmailGroup[]> {
  const { data, error } = await supabase.from("email_groups").select("*").order("name");
  if (error) throw error;
  return data as unknown as EmailGroup[];
}

export async function fetchEmailMembers(): Promise<EmailMember[]> {
  const { data, error } = await supabase.from("email_group_members").select("*").order("email");
  if (error) throw error;
  return data as unknown as EmailMember[];
}

export async function createCarrierGroup(name: string) {
  const { error } = await supabase
    .from("email_groups")
    .insert({ name: name.trim().toUpperCase(), kind: "carrier" });
  if (error) throw error;
}

export async function deleteCarrierGroup(id: string) {
  const { error } = await supabase
    .from("email_groups")
    .delete()
    .eq("id", id)
    .eq("kind", "carrier");
  if (error) throw error;
}

export async function addGroupMember(groupId: string, email: string) {
  const { error } = await supabase
    .from("email_group_members")
    .insert({ group_id: groupId, email: email.trim().toLowerCase() });
  if (error) throw error;
}

export async function removeGroupMember(id: string) {
  const { error } = await supabase.from("email_group_members").delete().eq("id", id);
  if (error) throw error;
}

export async function setGroupReceivesImport(id: string, value: boolean) {
  const { error } = await supabase
    .from("email_groups")
    .update({ receives_import: value })
    .eq("id", id);
  if (error) throw error;
}