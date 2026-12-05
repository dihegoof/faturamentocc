import { createContext, useContext, useState, type ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { Truck } from "lucide-react";
import type { Profile } from "@/lib/cargo";

// Slot global: o AccountShell registra aqui o botão Sair (e o nome de quem está logado).
type HeaderSlot = { trailing: ReactNode; setTrailing: (n: ReactNode) => void };
const HeaderSlotContext = createContext<HeaderSlot | null>(null);

export function HeaderSlotProvider({ children }: { children: ReactNode }) {
  const [trailing, setTrailing] = useState<ReactNode>(null);
  return (
    <HeaderSlotContext.Provider value={{ trailing, setTrailing }}>
      {children}
    </HeaderSlotContext.Provider>
  );
}

export function useHeaderSlot() {
  return useContext(HeaderSlotContext);
}

export function AppHeader({ profile, children }: { profile: Profile; children?: React.ReactNode }) {
  const slot = useContext(HeaderSlotContext);
  return (
    <header className="bg-hero text-primary-foreground">
      <div className="mx-auto flex max-w-[1500px] flex-wrap items-center gap-4 px-4 py-3 md:px-6">
        <Link to="/" className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-md bg-primary-foreground/15">
            <Truck className="h-5 w-5" />
          </span>
          <span className="font-display text-2xl font-bold uppercase tracking-wide">Cargas | Fountain Agua Mineral LTDA</span>
        </Link>
        <span className="text-sm font-semibold capitalize">{profile}</span>
        <div className="ml-auto flex flex-wrap items-center gap-2">
          {children}
          {slot?.trailing}
        </div>
      </div>
    </header>
  );
}