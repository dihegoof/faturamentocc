import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useState, type FormEvent } from "react";
import { Eye, EyeOff, KeyRound, Pencil, Trash2, UserCheck, UserPlus, UserX } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { supabase } from "@/integrations/supabase/client";
import { usersQuery, type AppProfile, type AppUser } from "@/lib/auth";
import { createAccount, deleteAccount, resetAccountPassword, updateAccount } from "@/lib/accounts.functions";
import { msg } from "@/lib/messages";



const PROFILES: { value: AppProfile; label: string }[] = [
  { value: "admin", label: msg("Admin") },
  { value: "faturamento", label: msg("Faturamento") },
  { value: "remessa", label: msg("Remessa") },
];

const profileLabel = (p: string) => PROFILES.find((x) => x.value === p)?.label ?? p;

export function UsersSection() {
  const qc = useQueryClient();
  const { data: users = [], isLoading } = useQuery(usersQuery);
  const { data: myId } = useQuery({
    queryKey: ["me"],
    queryFn: async () => (await supabase.auth.getUser()).data.user?.id ?? null,
  });
  const update = useServerFn(updateAccount);
  const remove = useServerFn(deleteAccount);
  const [editing, setEditing] = useState<AppUser | "new" | null>(null);
  const [resetting, setResetting] = useState<AppUser | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: usersQuery.queryKey });

  async function toggleActive(u: AppUser) {
    try {
      await update({ data: { id: u.id, active: !u.active } });
      toast.success(u.active ? msg("Usuário desativado") : msg("Usuário ativado")) + " com sucesso";
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  async function removeUser(u: AppUser) {
    if (!confirm(msg("Remover o usuário {email}? Esta ação não pode ser desfeita.", { "email": u.email }))) return;
    try {
      await remove({ data: { id: u.id } });
      toast.success(msg("Usuário removido"));
      await refresh();
    } catch (e) {
      toast.error((e as Error).message);
    }
  }

  return (
    <div className="space-y-4 rounded-lg border p-4">
      <div className="flex items-center gap-3">
        <h2 className="font-display text-xl font-bold">{msg("Usuários")}</h2>
        <Button size="sm" className="ml-auto" onClick={() => setEditing("new")}>
          <UserPlus className="mr-1 size-4" /> {msg("Novo usuário")}</Button>
      </div>

      <div className="rounded-md border bg-card">
        <table className="w-full text-sm">
          <thead className="bg-muted text-left text-xs text-muted-foreground">
            <tr>
              <th className="border-b px-3 py-2 font-medium">{msg("E-mail")}</th>
              <th className="border-b px-3 py-2 font-medium">{msg("Nome")}</th>
              <th className="border-b px-3 py-2 font-medium">{msg("Perfil")}</th>
              <th className="border-b px-3 py-2 font-medium">{msg("Situação")}</th>
              <th className="border-b px-3 py-2 font-medium"></th>
            </tr>
          </thead>
          <tbody>
            {users.map((u) => {
              const isMe = u.id === myId;
              return (
                <tr key={u.id} className="border-b last:border-0">
                  <td className="px-3 py-2 font-mono">
                    {u.email}
                    {isMe && <span className="ml-2 text-xs text-muted-foreground">{msg("(você)")}</span>}
                  </td>
                  <td className="px-3 py-2">{u.display_name || "—"}</td>
                  <td className="px-3 py-2">{profileLabel(u.profile)}</td>
                  <td className="px-3 py-2">
                    <span className={u.active ? "text-emerald-600" : "text-muted-foreground"}>
                      {u.active ? msg("Ativo") : msg("Inativo")}
                    </span>
                  </td>
                  <td className="px-3 py-2">
                    {!isMe && (
                      <div className="flex justify-end gap-1">
                        <Button
                          variant="ghost"
                          size="icon"
                          title={msg("Editar")}
                          onClick={() => setEditing(u)}
                        >
                          <Pencil className="size-4" />
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={u.active ? msg("Desativar") : msg("Ativar")}
                          onClick={() => toggleActive(u)}
                        >
                          {u.active ? (
                            <UserX className="size-4" />
                          ) : (
                            <UserCheck className="size-4" />
                          )}
                        </Button>
                        <Button
  variant="ghost"
  size="icon"
  title={msg("Redefinir senha")}
  onClick={() => setResetting(u)}
>
  <KeyRound className="size-4" />
</Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          title={msg("Remover")}
                          onClick={() => removeUser(u)}
                        >
                          <Trash2 className="size-4" />
                        </Button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
            {!isLoading && users.length === 0 && (
              <tr>
                <td colSpan={5} className="px-3 py-6 text-center text-muted-foreground">
                  {msg("Nenhum usuário cadastrado.")}</td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
      {resetting && (<ResetPasswordDialog user={resetting} onClose={() => setResetting(null)} />)}
      {editing && (
        <UserDialog
          user={editing === "new" ? undefined : editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            void refresh();
            setEditing(null);
          }}
        />
      )}
    </div>
  );
}

function UserDialog({
  user,
  onClose,
  onSaved,
}: {
  user?: AppUser | undefined;
  onClose: () => void;
  onSaved: () => void;
}) {
  const create = useServerFn(createAccount);
  const [password, setPassword] = useState("");
  const update = useServerFn(updateAccount);
  const [email, setEmail] = useState(user?.email ?? "");
  const [displayName, setDisplayName] = useState(user?.display_name ?? "");
  const [profile, setProfile] = useState<AppProfile>(user?.profile ?? "remessa");
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!displayName.trim()) {
      toast.error(msg("Por favor, informe um nome"));
      return;
    }
    setBusy(true);
    try {
      if (user) {
        await update({ data: { id: user.id, display_name: displayName.trim(), role: profile } });
        toast.success(msg("Usuário atualizado com sucesso"));
      } else {
        await create({
          data: { email: email.trim(), password, display_name: displayName.trim(), role: profile },
        });
        toast.success(msg("Usuário criado, liberado para autenticação"));
      }
      onSaved();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(o) => {
        if (!o) onClose();
      }}
    >
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{user ? msg("Editar usuário") : msg("Novo usuário")}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <div className="space-y-1">
            <Label htmlFor="user-email" className="text-xs">
              {msg("E-mail")}</Label>
            <Input
              id="user-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="h-9"
              disabled={!!user}
              autoFocus={!user}
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="user-name" className="text-xs">
              {msg("Nome")}</Label>
            <Input
              id="user-name"
              required
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="h-9"
            />
          </div>
          <div className="space-y-1">
            <Label htmlFor="user-profile" className="text-xs">
              {msg("Perfil")}</Label>
            <select
              id="user-profile"
              className="h-9 w-full rounded-md border bg-card px-2 text-sm"
              value={profile}
              onChange={(e) => setProfile(e.target.value as AppProfile)}
            >
              {PROFILES.map((p) => (
                <option key={p.value} value={p.value}>
                  {p.label}
                </option>
              ))}
            </select>
          </div>
          {!user && (
            <div className="space-y-1">
              <Label htmlFor="user-password" className="text-xs">
                {msg("Senha")}</Label>
              <Input
                id="user-password"
                type="text"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9 font-mono"
              />
            </div>
          )}
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>
              {msg("Cancelar")}</Button>
            <Button disabled={busy}>
              {busy ? msg("Salvando…") : user ? msg("Salvar") : msg("Criar usuário")}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function ResetPasswordDialog({ user, onClose }: { user: AppUser; onClose: () => void }) {
  const reset = useServerFn(resetAccountPassword);
  const [password, setPassword] = useState("");
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);

  async function save(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      await reset({ data: { id: user.id, password } });
      toast.success(msg("Senha redefinida. Passe a nova senha para o usuário."));
      onClose();
    } catch (err) {
      toast.error((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => { if (!o) onClose(); }}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>{msg("Redefinir senha de {email}", { email: user.email })}</DialogTitle>
        </DialogHeader>
        <form onSubmit={save} className="space-y-3">
          <p className="text-sm text-muted-foreground">
            {msg("A senha atual não fica guardada em texto, então não dá para mostrar. Defina uma nova senha aqui.")}
          </p>
          <div className="space-y-1">
            <Label htmlFor="reset-password" className="text-xs">{msg("Nova senha")}</Label>
            <div className="relative">
              <Input
                id="reset-password"
                type={show ? "text" : "password"}
                required
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="h-9 pr-9 font-mono"
                autoFocus
              />
              <button
                type="button"
                aria-label={show ? msg("Ocultar senha") : msg("Mostrar senha")}
                title={show ? msg("Ocultar senha") : msg("Mostrar senha")}
                onClick={() => setShow((v) => !v)}
                className="absolute right-1 top-1/2 -translate-y-1/2 rounded p-1 text-muted-foreground hover:bg-muted"
              >
                {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
              </button>
            </div>
          </div>
          <div className="flex justify-end gap-2 pt-1">
            <Button type="button" variant="outline" onClick={onClose}>{msg("Cancelar")}</Button>
            <Button disabled={busy}>{busy ? msg("Salvando…") : msg("Redefinir senha")}</Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
