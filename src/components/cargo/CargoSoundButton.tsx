import { Volume2, VolumeX } from "lucide-react";
import { Button } from "@/components/ui/button";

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
  const label = active ? "Desativar avisos sonoros" : "Ativar avisos sonoros";
  return (
    <Button
      type="button"
      size="sm"
      variant="ghost"
      onClick={onToggle}
      aria-label={label}
      title={blocked ? "Clique para liberar o som neste navegador" : label}
      className="text-primary-foreground hover:bg-primary-foreground/15"
    >
      {active ? <Volume2 className="h-4 w-4" /> : <VolumeX className="h-4 w-4" />}
      Som
    </Button>
  );
}
