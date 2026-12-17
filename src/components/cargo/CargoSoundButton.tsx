import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { msg } from "@/lib/messages";


export function CargoSoundButton({
  enabled,
  blocked,
  onToggle,
}: {
  enabled: boolean;
  blocked: boolean;
  onToggle: () => void;
}) {
  const active = enabled && !blocked;
  const label = active ? msg("Desativar avisos sonoros") : msg("Ativar avisos sonoros");
  return (
    <Button
      type="button"
      size="icon"
      variant="ghost"
      onClick={onToggle}
      aria-label={label}
      title={blocked ? msg("Clique para liberar o som neste navegador") : label}
      className="h-9 w-9 text-primary-foreground hover:bg-primary-foreground/15"
    >
      {active ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
    </Button>
  );
}
