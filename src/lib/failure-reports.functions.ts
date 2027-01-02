import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { SupabaseClient } from "@supabase/supabase-js";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import type { Database } from "@/integrations/supabase/types";
import { msg } from "@/lib/messages";

type AuthedContext = { supabase: SupabaseClient<Database>; userId: string };

async function assertAdmin(context: AuthedContext) {
  const { data: allowed, error } = await context.supabase.rpc("has_role", {
    _user_id: context.userId,
    _role: "admin",
  });
  if (error || !allowed) {
    throw new Error(msg("Somente o administrador pode responder relatos de falha."));
  }
}

export const replyToFailureReport = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z
      .object({
        id: z.string().uuid(),
        message: z.string().trim().min(1).max(4000),
      })
      .parse(input),
  )
  .handler(async ({ data, context }) => {
    await assertAdmin(context);

    const apiKey = process.env["BREVO_API_KEY"]?.trim();
    const senderEmail = process.env["BREVO_SENDER_EMAIL"]?.trim();
    const senderName =
      process.env["BREVO_SENDER_NAME"]?.trim() || msg("Sistema de Cargas Fountain");
    if (!apiKey || !senderEmail) {
      throw new Error(
        msg(
          "Envio de e-mail ainda não configurado. Configure BREVO_API_KEY e BREVO_SENDER_EMAIL na Cloudflare.",
        ),
      );
    }

    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: report, error: reportError } = await supabaseAdmin
      .from("failure_reports")
      .select("id, user_id, reporter, description")
      .eq("id", data.id)
      .maybeSingle();
    if (reportError) throw new Error(reportError.message);
    if (!report) throw new Error(msg("Relato não encontrado."));

    const { data: profile } = await supabaseAdmin
      .from("profiles")
      .select("email, display_name")
      .eq("id", report.user_id)
      .maybeSingle();

    let recipientEmail = profile?.email?.trim();
    let recipientName = profile?.display_name?.trim() || report.reporter;
    if (!recipientEmail) {
      const { data: authUser } = await supabaseAdmin.auth.admin.getUserById(report.user_id);
      recipientEmail = authUser.user?.email?.trim();
      recipientName =
        recipientName ||
        String(authUser.user?.user_metadata?.["display_name"] ?? "").trim() ||
        recipientEmail ||
        "";
    }
    if (!recipientEmail) {
      throw new Error(msg("Não encontrei o e-mail do usuário deste relato."));
    }

    const textContent = [
      msg("Olá, {name}.", { name: recipientName || recipientEmail }),
      "",
      msg("Resposta do administrador:"),
      data.message,
      "",
      msg("Seu relato:"),
      report.description,
    ].join("\n");

    const response = await fetch("https://api.brevo.com/v3/smtp/email", {
      method: "POST",
      headers: {
        accept: "application/json",
        "api-key": apiKey,
        "content-type": "application/json",
      },
      body: JSON.stringify({
        sender: { email: senderEmail, name: senderName },
        to: [{ email: recipientEmail, name: recipientName || recipientEmail }],
        replyTo: { email: senderEmail, name: senderName },
        subject: msg("Resposta ao seu relato de falha"),
        textContent,
      }),
    });

    if (!response.ok) {
      const detail = await response.text().catch(() => "");
      throw new Error(
        detail
          ? `Brevo: ${detail.slice(0, 300)}`
          : `Brevo: ${response.status} ${response.statusText}`,
      );
    }

    const { error: updateError } = await supabaseAdmin
      .from("failure_reports")
      .update({
        responded_at: new Date().toISOString(),
        admin_response: data.message,
      } as never)
      .eq("id", data.id);
    if (updateError) {
      throw new Error(
        msg("Resposta enviada para o e-mail do usuário.") + ` ${updateError.message}`,
      );
    }

    return { success: true };
  });