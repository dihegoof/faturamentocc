import { Search } from "lucide-react";
import { Input } from "@/components/ui/input";
import { msg } from "@/lib/messages";


export function SearchBox({ value, onChange, onEnter }: { value: string; onChange: (v: string) => void; onEnter?: () => void }) {
  return (
    <div className="relative mx-auto w-full max-w-2xl">
      <Search className="pointer-events-none absolute left-4 top-1/2 h-5 w-5 -translate-y-1/2 text-muted-foreground" />
      <Input
        autoFocus
        value={value}
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key === "Enter") onEnter?.();
        }}
        placeholder={msg("Digite o tansporte, placa ou transportadora…")}
        className="h-14 rounded-xl bg-card pl-12 text-lg shadow-sm"
      />
    </div>
  );
}
