import { cardTone, type CargoLoad } from "@/lib/cargo";

type ToneLoad = {
  status: string;
  has_exit?: boolean | null;
  liquidated_at?: string | null;
};

export const TONE_CLASS: Record<string, string> = {
  pendente: "bg-tone-pendente text-foreground",
  faturado: "bg-tone-faturado text-foreground",
  impressa: "bg-tone-impressa text-foreground",
  corte: "bg-tone-corte text-foreground ring-2 ring-destructive/50",
  cancelada: "bg-red-600 text-white ring-2 ring-red-800",
  concluida: "bg-green-700 text-white",
  "finalizada-sem": "bg-green-200 text-green-950",
  liquidada: "bg-orange-200 text-orange-950",
  pendente_remessa: "bg-card text-muted-foreground ring-1 ring-border",
  erro_virada: "bg-tone-corte text-foreground ring-2 ring-destructive/50",
};

export const NEUTRAL_TONE = "bg-card text-card-foreground ring-1 ring-border";

export const isLiquidated = (l: ToneLoad): boolean => !!l.liquidated_at;

export const toneFor = (l: ToneLoad, _colored = true): string => {
  if (l.status === "cancelada") return TONE_CLASS["cancelada"]!;
  if (isLiquidated(l)) return TONE_CLASS["liquidada"]!;
  if (l.status === "finalizada") {
    return l.has_exit === false ? TONE_CLASS["finalizada-sem"]! : TONE_CLASS["concluida"]!;
  }
  return TONE_CLASS[cardTone(l as CargoLoad)] ?? TONE_CLASS["pendente"]!;
};