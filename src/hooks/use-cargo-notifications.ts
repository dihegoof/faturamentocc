import { useCallback, useEffect, useRef, useState } from "react";
import { toast } from "sonner";
import type { CargoLoad, Profile } from "@/lib/cargo";
import { msg } from "@/lib/messages";


export type CargoNotificationKind = "imported" | "error";

/** Preferência de som compartilhada entre o menu de perfil e o botão de som das telas. */
export const SOUND_EVENT = "cargo-sound-changed";
const SOUND_KEY = "cargo-sound-enabled";

export function getSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  return window.localStorage.getItem(SOUND_KEY) !== "0";
}

export function setSoundEnabled(enabled: boolean): void {
  window.localStorage.setItem(SOUND_KEY, enabled ? "1" : "0");
  window.dispatchEvent(new Event(SOUND_EVENT));
}

export type CargoNotificationEvent = "INSERT" | "UPDATE" | "DELETE";

/** Decide quais mudanças merecem aviso em cada setor, sem depender da tela aberta no outro setor. */
export function cargoNotificationForEvent(
  profile: Profile,
  event: CargoNotificationEvent,
  next: CargoLoad | null,
  previous: Partial<CargoLoad>,
): CargoNotificationKind | null {
  if (!next) return null;

  if (profile === "faturamento") {
    const newRemessaLoad = event === "INSERT" && next.source !== "agenda";
    const linkedByRemessa =
      event === "UPDATE" && previous.status === "pendente_remessa" && next.status === "pendente";
    return newRemessaLoad || linkedByRemessa ? "imported" : null;
  }

  const hasError = next.status === "corte" && !!next.corte_reason?.trim();
  const errorChanged = previous.status !== next.status || previous.corte_reason !== next.corte_reason;
  return event === "UPDATE" && hasError && errorChanged ? "error" : null;
}

/** Dois toques suaves para importação; dois graves para erro. Não usa arquivos ou serviços externos. */
export function playCargoSound(context: AudioContext, kind: CargoNotificationKind): void {
  const notes = kind === "imported"
    ? [
        { frequency: 660, offset: 0, duration: 0.13 },
        { frequency: 880, offset: 0.16, duration: 0.2 },
      ]
    : [
        { frequency: 260, offset: 0, duration: 0.18 },
        { frequency: 190, offset: 0.22, duration: 0.26 },
      ];
  const startedAt = context.currentTime;

  for (const note of notes) {
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = startedAt + note.offset;
    const end = start + note.duration;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(note.frequency, start);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(kind === "error" ? 0.2 : 0.14, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, end);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(end + 0.02);
  }
}

function loadLabel(load: CargoLoad | null): string {
  return load?.plate ?? (load ? msg("Carga {load_number}", { load_number: load.load_number }) : msg("Carga"));
}

export function useCargoNotifications(profile: Profile) {
  const [enabled, setEnabled] = useState(getSoundEnabled);
  const [blocked, setBlocked] = useState(false);
  const enabledRef = useRef(getSoundEnabled());
  const blockedRef = useRef(false);
  const contextRef = useRef<AudioContext | null>(null);
  const importTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pendingImportsRef = useRef<{ count: number; last: CargoLoad | null }>({ count: 0, last: null });

  const getContext = useCallback((): AudioContext | null => {
    if (contextRef.current) return contextRef.current;
    if (typeof window === "undefined") return null;
    const Context = window.AudioContext ??
      (window as typeof window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Context) return null;
    contextRef.current = new Context();
    return contextRef.current;
  }, []);

  const activate = useCallback(async (): Promise<AudioContext | null> => {
    const context = getContext();
    if (!context) return null;
    try {
      if (context.state === "suspended") await context.resume();
      if (context.state !== "running") throw new Error(msg("Áudio ainda bloqueado"));
      blockedRef.current = false;
      setBlocked(false);
      return context;
    } catch {
      blockedRef.current = true;
      setBlocked(true);
      return null;
    }
  }, [getContext]);

  const ring = useCallback(async (kind: CargoNotificationKind) => {
    if (!enabledRef.current) return;
    const wasBlocked = blockedRef.current;
    const context = await activate();
    if (!context) {
      if (!wasBlocked) {
        toast.info(msg("Clique no botão Som para liberar os avisos sonoros deste navegador."));
      }
      return;
    }
    playCargoSound(context, kind);
  }, [activate]);

  const notify = useCallback((
    event: CargoNotificationEvent,
    next: CargoLoad | null,
    previous: Partial<CargoLoad>,
  ) => {
    const kind = cargoNotificationForEvent(profile, event, next, previous);
    if (!kind || !enabledRef.current) return;

    if (kind === "error") {
      toast.error(msg("{formatado}: carga marcada com erro pelo Faturamento.", { "formatado": loadLabel(next) }));
      void ring("error");
      return;
    }

    // Uma importação por texto gera vários INSERTs: um aviso para o lote inteiro.
    pendingImportsRef.current.count += 1;
    pendingImportsRef.current.last = next;
    if (importTimerRef.current) clearTimeout(importTimerRef.current);
    importTimerRef.current = setTimeout(() => {
      importTimerRef.current = null;
      const pending = pendingImportsRef.current;
      pendingImportsRef.current = { count: 0, last: null };
      if (!enabledRef.current || !pending.count) return;
      const description = pending.count === 1
        ? msg("{carga} foi importada pela Remessa.", { carga: loadLabel(pending.last) })
        : msg("{quantidade} cargas foram importadas pela Remessa.", { quantidade: pending.count });
      toast.success(msg("Nova importação da Remessa"), { description });
      void ring("imported");
    }, 450);
  }, [profile, ring]);

  useEffect(() => {
  const sync = () => {
    enabledRef.current = getSoundEnabled();
    setEnabled(enabledRef.current);
  };
  window.addEventListener(SOUND_EVENT, sync);
  return () => window.removeEventListener(SOUND_EVENT, sync);
}, []);


  useEffect(() => {
    const unlock = () => {
      if (enabledRef.current) void activate();
    };
    window.addEventListener("pointerdown", unlock, { passive: true });
    window.addEventListener("keydown", unlock);
    return () => {
      window.removeEventListener("pointerdown", unlock);
      window.removeEventListener("keydown", unlock);
    };
  }, [activate]);

  useEffect(() => () => {
    if (importTimerRef.current) clearTimeout(importTimerRef.current);
    if (contextRef.current) void contextRef.current.close();
  }, []);

  const toggle = useCallback(() => {
    if (enabledRef.current && !blockedRef.current) {
      enabledRef.current = false;
      setEnabled(false);
      if (importTimerRef.current) clearTimeout(importTimerRef.current);
      importTimerRef.current = null;
      pendingImportsRef.current = { count: 0, last: null };
      return;
    }

    enabledRef.current = true;
    setEnabled(true);
    void activate().then((context) => {
      if (context && enabledRef.current) playCargoSound(context, "imported");
    });
  }, [activate]);

  return { enabled, blocked, notify, toggle };
}
