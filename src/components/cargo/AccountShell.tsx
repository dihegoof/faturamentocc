import { useEffect, useState, type ReactNode } from "react";
import { Link, useLocation, useNavigate } from "@tanstack/react-router";
import { useQueryClient } from "@tanstack/react-query";
import { getCurrentUser, canAccess, homeFor, type AppUser } from "@/lib/auth";
import { supabase } from "@/integrations/supabase/client";
import { ReportFooter } from "@/components/cargo/ReportFooter";
import { ProfileMenu } from "@/components/cargo/ProfileMenu";
import { HeaderSlotProvider, useHeaderSlot } from "@/components/cargo/AppHeader";
import { msg } from "@/lib/messages";


export function AccountShell({ children }: { children: ReactNode }) {
  return (
    <HeaderSlotProvider>
      <ShellInner>{children}</ShellInner>
    </HeaderSlotProvider>
  );
}

function ShellInner({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<AppUser | null>(null);
  const path = useLocation({ select: (l) => l.pathname });
  const navigate = useNavigate();
  const qc = useQueryClient();
  const slot = useHeaderSlot();

  // AJUSTE: se o campo que marca o admin for outro, troque esta linha.
  const isAdmin = user?.profile === "admin";

  // Admin acessa todas as abas. Cada setor acessa só a própria.
  const allowed = (u: AppUser, p: string) => u.profile === "admin" || canAccess(u.profile, p);

  useEffect(() => {
    let current = true;
    getCurrentUser().then((u) => {
      if (!current) return;
      if (!u) {
        void navigate({ to: "/auth", replace: true });
        return;
      }
      if (!allowed(u, path)) {
        void navigate({ to: homeFor(u.profile), replace: true });
        return;
      }
      setUser(u);
    });
    return () => {
      current = false;
    };
  }, [navigate, path]);

  // Botão Sair vai para o cabeçalho vermelho (para todos).
  // Menu de perfil (bonequinho) vai para o cabeçalho vermelho (para todos).
const setTrailing = slot?.setTrailing;
useEffect(() => {
  if (!setTrailing || !user) return;
  setTrailing(
    <ProfileMenu
      user={user}
      onLogout={logout}
      onNameChange={(name) => setUser((u) => (u ? { ...u, display_name: name } : u))}
    />,
  );
  return () => setTrailing(null);
  // logout é recriado a cada render, mas usa só qc e navigate, estáveis.
  // eslint-disable-next-line react-hooks/exhaustive-deps
}, [setTrailing, user]);

  if (!user || !allowed(user, path))
    return <p className="p-6 text-muted-foreground">{msg("Carregando conta…")}</p>;

  async function logout() {
    await qc.cancelQueries();
    qc.clear();
    await supabase.auth.signOut();
    await navigate({ to: "/auth", replace: true });
  }

  // Setor (não admin): sem faixa preta.
  if (!isAdmin) {
    return <div className="min-h-screen bg-background">{children}<ReportFooter reporter={user.display_name || user.email} /></div>;
  }

  // Admin: faixa preta com todas as abas (sem o Sair, que agora fica no vermelho).
  return (
    <div className="min-h-screen bg-background">
      <header className="flex flex-wrap items-center gap-3 border-b bg-sidebar px-4 py-2 text-sidebar-foreground">
        <span className="font-semibold">{user.display_name || user.email}</span>
        <nav className="flex flex-wrap gap-1 text-sm">
          {(
            [
              ["/faturamento", msg("Faturamento")],
              ["/remessa", msg("Remessa")],
              ["/painel", msg("Painel")],
            ] as const
          ).map(([to, label]) => (
            <Link
              key={to}
              to={to}
              className="rounded px-2.5 py-1 hover:bg-sidebar-accent"
              activeProps={{ className: "bg-sidebar-accent font-semibold" }}
            >
              {label}
            </Link>
          ))}
        </nav>
      </header>
      {children}
      <ReportFooter reporter={user.display_name || user.email} />
    </div>
  );
}
