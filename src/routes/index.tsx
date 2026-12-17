import { createFileRoute } from "@tanstack/react-router";
import { LoginPage } from "@/components/auth/LoginPage";
import { msg } from "@/lib/messages";


export const Route = createFileRoute("/")({
  head: () => ({
    meta: [
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
      { title: msg("Cargas Fountain Agua Mineral LTDA | Controle operacional de cargas") },
      { name: "description", content: msg("Gestão operacional de cargas com perfis de Faturamento e Remessa.") },
      { property: "og:title", content: msg("Cargas Fountain Agua Mineral LTDA | Controle operacional") },
      { property: "og:description", content: msg("Gestão operacional de cargas com perfis de Faturamento e Remessa.") },
    ],
  }),
  component: LoginPage,
});
