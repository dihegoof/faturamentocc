import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/auth/LoginPage";
import { msg } from "@/lib/messages";

export const Route = createFileRoute("/auth")({
  head: () => ({ meta: [
    { title: msg("Entrar | Cargas Fountain Agua Mineral LTDA") },
    { name: "description", content: msg("Acesso por e-mail à operação de cargas Fountain Agua Mineral LTDA.") },
    { property: "og:title", content: msg("Atutentique-se! Cargas F. A. M. LTDA") },
    { property: "og:description", content: msg("Acesso à plataforma operacional de cargas.") },
    { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary_large_image" },
  ] }),
  component: LoginPage,
});
