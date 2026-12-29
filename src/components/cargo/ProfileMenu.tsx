import { useEffect, useState } from "react";
import { KeyRound, LogOut, Pencil, Volume2, VolumeX } from "lucide-react";
import { toast } from "sonner";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Switch } from "@/components/ui/switch";
import { supabase } from "@/integrations/supabase/client";
import type { AppUser } from "@/lib/auth";
import { msg } from "@/lib/messages";
import { getSoundEnabled, setSoundEnabled, SOUND_EVENT } from "@/hooks/use-cargo-notifications";
import { loadPreferences } from "@/lib/preferences";

const PROFILE_LABEL: Record<AppUser["profile"], "Administrador" | "Faturamento" | "Remessa"> = {
  admin: "Administrador",
  faturamento: "Faturamento",
  remessa: "Remessa",
};

function initials(user: AppUser): string {
  const base = (user.display_name || user.email).trim();
  const parts = base.split(/\s+/).filter(Boolean);
  if (parts.length >= 2) return ((parts[0]?.[0] ?? "") + (parts[parts.length - 1]?.[0] ?? "")).toUpperCase();
  return base.slice(0, 2).toUpperCase();
}

export function ProfileMenu({
  user,
  onLogout,
  onNameChange,
}: {
  user: AppUser;
  onLogout: () => void;
  onNameChange: (name: string) => void;
}) {
  const [sound, setSound] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [passwordOpen, setPasswordOpen] = useState(false);
  const [name, setName] = useState(user.display_name);
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    void loadPreferences();
    setSound(getSoundEnabled());
    const sync = () => setSound(getSoundEnabled());
    window.addEventListener(SOUND_EVENT, sync);
    return () => window.removeEventListener(SOUND_EVENT, sync);
  }, []);

  async function saveName() {
    const clean = name.trim();
    if (!clean) return;
    setSaving(true);
    const { error } = await supabase
      .from("profiles")
      .update({ display_name: clean })
      .eq("id", user.id);
    setSaving(false);
    if (error) {
      toast.error(msg("Não foi possível salvar o nome."));
      return;
    }
    onNameChange(clean);
    setEditOpen(false);
    toast.success(msg("Perfil atualizado."));
  }

  async function savePassword() {
    if (password.length < 6) {
      toast.error(msg("Senha muito curta: use pelo menos 6 caracteres."));
      return;
    }
    if (password !== confirm) {
      toast.error(msg("As senhas não conferem."));
      return;
    }
    setSaving(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSaving(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    setPassword("");
    setConfirm("");
    setPasswordOpen(false);
    toast.success(msg("Senha alterada."));
  }

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            aria-label={msg("Meu perfil")}
            title={msg("Meu perfil")}
            className="rounded-full text-primary-foreground hover:bg-primary-foreground/15"
          >
            <Avatar className="size-8">
              <AvatarFallback className="bg-primary-foreground/20 text-xs font-bold text-primary-foreground">
                {initials(user)}
              </AvatarFallback>
            </Avatar>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-64">
          <DropdownMenuLabel className="font-normal">
            <div className="truncate font-semibold">{user.display_name || user.email}</div>
            <div className="truncate text-xs text-muted-foreground">{user.email}</div>
            <div className="mt-1 text-xs font-medium text-muted-foreground">
              {msg(PROFILE_LABEL[user.profile])}
            </div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onSelect={(e) => {
              e.preventDefault();
              setSoundEnabled(!sound);
            }}
            className="justify-between"
          >
            <span className="flex items-center gap-2">
              {sound ? <Volume2 className="size-4" /> : <VolumeX className="size-4" />}
              {msg("Avisos sonoros")}
            </span>
            <Switch checked={sound} aria-label={msg("Avisos sonoros")} />
          </DropdownMenuItem>
          <DropdownMenuItem
            onSelect={() => {
              setName(user.display_name);
              setEditOpen(true);
            }}
          >
            <Pencil className="size-4" /> {msg("Editar perfil")}
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setPasswordOpen(true)}>
            <KeyRound className="size-4" /> {msg("Alterar senha")}
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem onSelect={onLogout}>
            <LogOut className="size-4" /> {msg("Sair")}
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{msg("Editar perfil")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-name">{msg("Nome")}</Label>
              <Input
                id="profile-name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label>{msg("E-mail")}</Label>
              <Input value={user.email} disabled />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setEditOpen(false)}>
              {msg("Cancelar")}
            </Button>
            <Button onClick={saveName} disabled={saving || !name.trim()}>
              {msg("Salvar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={passwordOpen} onOpenChange={setPasswordOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>{msg("Alterar senha")}</DialogTitle>
          </DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label htmlFor="profile-password">{msg("Nova senha")}</Label>
              <Input
                id="profile-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoFocus
              />
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="profile-password-confirm">{msg("Confirmar nova senha")}</Label>
              <Input
                id="profile-password-confirm"
                type="password"
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
              />
            </div>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setPasswordOpen(false)}>
              {msg("Cancelar")}
            </Button>
            <Button onClick={savePassword} disabled={saving || !password || !confirm}>
              {msg("Salvar")}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
