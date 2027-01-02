import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import { AccountShell } from "@/components/cargo/AccountShell";
import { CatalogSection } from "@/components/cargo/CatalogSection";
import { ClientsSection } from "@/components/cargo/ClientsSection";
import { ContactsSection } from "@/components/cargo/ContactsSection";
import { UsersSection } from "@/components/cargo/UsersSection";
import { ArchiveSection } from "@/components/cargo/ArchiveSection";
import { AgendaSection } from "@/components/cargo/AgendaSection";
import { AgendaSyncToggle } from "@/components/cargo/AgendaSyncToggle";
import { DeletedLoadsSection } from "@/components/cargo/DeletedLoadsSection";
import { getCurrentUser } from "@/lib/auth";
import { SectionInfo } from "@/components/cargo/SectionInfo";
import { FailureReportsSection } from "@/components/cargo/FailureReportsSection";
import { EraseAllButton } from "@/components/cargo/EraseAllButton";
import { msg } from "@/lib/messages";


export const Route = createFileRoute("/_authenticated/painel")({
  head: () => ({
    meta: [
      { title: msg("Painel | Cargas Fountain Agua Mineral LTDA") },
      { name: "description", content: msg("Cadastros de clientes, e-mails de CT-e, produtos e usuários.") },
      { property: "og:title", content: msg("Painel | Cargas Fountain Agua Mineral LTDA") },
      { property: "og:description", content: msg("Cadastros da plataforma de cargas.") },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: () => (
    <AccountShell>
      <Painel />
    </AccountShell>
  ),
});

const SECOES: Record<string, { titulo: string; detalhe: string }> = {
  config: {
    titulo: msg("Configurações do sistema"),
    detalhe: msg("Liga e desliga os recursos do app. Sincronização da Agenda: com ela ligada o Faturamento sobe a agenda e as cargas ficam aguardando a Remessa. Desligada, o app funciona como antes."),
  },
  agenda: {
    titulo: msg("Agenda do dia seguinte"),
    detalhe: msg("Upload da agenda do dia seguinte. Sobe o arquivo .xlsx da agenda. O app lê a aba Programação e cria as cargas aguardando a Remessa definir placa e transportadora. O transporte é a chave que liga a carga à Remessa."),
  },
  excluidas: {
    titulo: msg("Cargas excluídas"),
    detalhe: msg("Cargas fora do painel, com restaurar. A exclusão tira a carga da operação para todos. Ela continua aqui e pode voltar ao painel a qualquer momento. Nada é apagado do sistema antes de 6 meses."),
  },
  falhas: {
    titulo: msg("Relatos de falha"),
    detalhe: msg("Falhas relatadas pelos usuários no rodapé das telas. Veja quem enviou, quando e em qual tela, responda por e-mail, exclua ou marque como validado."),
  },
  arquivo: {
    titulo: msg("Retenção e arquivo morto"),
    detalhe: msg("Todo o histórico fica no sistema por no mínimo 6 meses. Passado esse prazo o período é exportado e compactado para o arquivo morto, e o expurgo só libera depois da carência."),
  },
  clientes: {
    titulo: msg("Cadastro de centros e clientes"),
    detalhe: msg("Centro (sigla), nome, CNPJ, código do cliente, itinerário e tipo de pallet. O código do centro liga a carga ao cliente no espelho."),
  },
  emails: {
    titulo: msg("Destinatários do CT-e manual"),
    detalhe: msg("Para fixo, cópia fixa e e-mails por transportadora. É daqui que saem os destinatários do e-mail de solicitação de CT-e."),
  },
  catalogo: {
    titulo: msg("Catálogo de produtos"),
    detalhe: msg("Código, descrição, caixas por pallet e código SAP. Serve para conferir as caixas das cargas e calcular pallets."),
  },
  usuarios: {
    titulo: msg("Usuários da plataforma"),
    detalhe: msg("Cadastro de quem acessa o app, com o perfil de cada um: administrador, faturamento ou remessa."),
  },
};

function Bloco({ id, children, show = true }: { id: string; children: ReactNode; show?: boolean }) {
  if (!show) return null;
  const s = SECOES[id];
  if (!s) return null;
  return (
    <section className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex items-center gap-2">
        <h2 className="font-display text-xl font-bold">{s.titulo}</h2>
        <SectionInfo title={s.titulo} detail={s.detalhe} />
      </div>
      {children}
    </section>
  );
}

function Painel() {
  const { data: me } = useQuery({ queryKey: ["me-profile"], queryFn: getCurrentUser });
  const isAdmin = me?.profile === "admin";
  

  return (
    <main className="mx-auto max-w-6xl space-y-5 p-4 md:p-6">
      <h1 className="font-display text-3xl font-bold">{msg("Painel")}</h1>

      <Bloco id="config" show={isAdmin}>
        <AgendaSyncToggle me={me?.display_name ?? me?.email ?? undefined} />
      </Bloco>

      <Bloco id="agenda" show={isAdmin}>
        <AgendaSection uploadedBy={me?.display_name ?? me?.email ?? undefined} />
      </Bloco>

      <Bloco id="excluidas" show={isAdmin}>
        <DeletedLoadsSection />
      </Bloco>

      <Bloco id="falhas" show={isAdmin}>
        <FailureReportsSection />
      </Bloco>

      <Bloco id="arquivo" show={isAdmin}>
        <ArchiveSection />
      </Bloco>

      <Bloco id="clientes">
        <ClientsSection />
      </Bloco>

      <Bloco id="emails">
        <ContactsSection />
      </Bloco>

      <Bloco id="catalogo">
        <CatalogSection />
      </Bloco>

      <Bloco id="usuarios" show={isAdmin}>
        <UsersSection />
      </Bloco>
    </main>
  );
}