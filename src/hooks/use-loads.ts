import { useEffect, useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { RealtimeChannel } from "@supabase/supabase-js";
import { supabase } from "@/integrations/supabase/client";
import { buildLoadPatch, fetchLoadsSince, updateLoad, type LoadPatch } from "@/lib/cargo-api";
import { localDay, todayISO, type CargoLoad, type Profile } from "@/lib/cargo";
import { useCargoNotifications } from "@/hooks/use-cargo-notifications";

type LoadCacheEvent = "INSERT" | "UPDATE" | "DELETE";
type NotifyLoadEvent = ReturnType<typeof useCargoNotifications>["notify"];

function belongsToLoadsQuery(load: CargoLoad, key: readonly unknown[]): boolean {
  const start = key[1] === "range" && typeof key[2] === "string" ? key[2] : null;
  return !start || load.load_date >= start || localDay(load.created_at) === todayISO();
}

/** Aplica o evento no cache sem apagar os produtos já carregados nem baixar a lista de novo. */
export function applyLoadCacheEvent(
  qc: QueryClient,
  event: LoadCacheEvent,
  next: CargoLoad | null,
  previous: Partial<CargoLoad>,
): boolean {
  const id = next?.id ?? previous.id;
  if (!id) return false;
  let plateHistoryChanged = event !== "UPDATE";

  for (const [key, current] of qc.getQueriesData<CargoLoad[]>({ queryKey: ["loads"] })) {
    if (!current) continue;
    const existing = current.find((load) => load.id === id);

    if (event === "DELETE" || next?.deleted_at) {
      if (existing) plateHistoryChanged = true;
      qc.setQueryData(key, current.filter((load) => load.id !== id));
      continue;
    }
    if (!next) continue;

    if (existing) {
      if (
        existing.plate !== next.plate ||
        existing.pallets !== next.pallets ||
        existing.load_date !== next.load_date
      ) {
        plateHistoryChanged = true;
      }
      qc.setQueryData(
        key,
        current.map((load) => (load.id === id ? { ...load, ...next } : load)),
      );
      continue;
    }

    if (event === "INSERT" && belongsToLoadsQuery(next, key)) {
      qc.setQueryData(key, [...current, { ...next, cargo_products: [] }]);
    }
  }

  return plateHistoryChanged;
}

function useCargoRealtime(start: string, notify: NotifyLoadEvent) {
  const qc = useQueryClient();
  useEffect(() => {
    const timers: Record<string, ReturnType<typeof setTimeout> | undefined> = {};
    const scheduleInvalidation = (name: string, queryKey: string[]) => {
      const current = timers[name];
      if (current) clearTimeout(current);
      timers[name] = setTimeout(() => {
        void qc.invalidateQueries({ queryKey });
      }, 250);
    };
    const onLoadChange = (
      event: LoadCacheEvent,
      next: CargoLoad | null,
      previous: Partial<CargoLoad>,
    ) => {
      const id = next?.id ?? previous.id;
      const cached = id
        ? qc.getQueriesData<CargoLoad[]>({ queryKey: ["loads"] })
            .flatMap(([, loads]) => loads ?? [])
            .find((load) => load.id === id)
        : undefined;
      // O banco nem sempre envia o registro anterior completo; o cache evita repetir aviso de erro.
      notify(event, next, { ...cached, ...previous });
      const historyChanged = applyLoadCacheEvent(qc, event, next, previous);
      // Um INSERT ainda não traz os produtos; uma leitura agrupada completa somente a importação.
      if (event === "INSERT") scheduleInvalidation("loads", ["loads"]);
      if (historyChanged) scheduleInvalidation("plates", ["plate-history"]);
    };

    let subscribedOnce = false;
    const channel = supabase
      .channel(`loads-${Math.random().toString(36).slice(2)}`)
      .on("postgres_changes", { event: "INSERT", schema: "public", table: "cargo_loads" }, (payload) => {
        onLoadChange("INSERT", payload.new as CargoLoad, {});
      })
      .on("postgres_changes", { event: "UPDATE", schema: "public", table: "cargo_loads" }, (payload) => {
        onLoadChange("UPDATE", payload.new as CargoLoad, payload.old as Partial<CargoLoad>);
      })
      .on("postgres_changes", { event: "DELETE", schema: "public", table: "cargo_loads" }, (payload) => {
        onLoadChange("DELETE", null, payload.old as Partial<CargoLoad>);
      })
      .on("postgres_changes", { event: "*", schema: "public", table: "cargo_history" }, () => {
        scheduleInvalidation("details", ["load-detail"]);
      })
      .subscribe((status) => {
        if (status !== "SUBSCRIBED") return;
        const state = qc.getQueryState(["loads", "range", start]);
        const needsCatchUp =
          subscribedOnce ||
          (!!state && state.fetchStatus !== "fetching" && Date.now() - state.dataUpdatedAt > 10_000);
        subscribedOnce = true;
        if (needsCatchUp) {
          scheduleInvalidation("loads", ["loads"]);
          scheduleInvalidation("plates", ["plate-history"]);
          scheduleInvalidation("details", ["load-detail"]);
        }
      });
    return () => {
      for (const timer of Object.values(timers)) if (timer) clearTimeout(timer);
      supabase.removeChannel(channel);
    };
  }, [qc, start, notify]);
}

export function last30(): string[] {
  const out: string[] = [];
  const base = new Date(todayISO() + "T12:00");
  for (let i = 0; i < 30; i++) {
    const d = new Date(base);
    d.setDate(base.getDate() - i);
    out.push(d.toISOString().slice(0, 10));
  }
  return out;
}

/** Loads predicted in the last 30 days (or later) plus everything imported today, kept live. */
export function useLoadsRange(profile: Profile) {
  const days = useMemo(last30, []);
  const start = days[29] ?? todayISO();
  const sound = useCargoNotifications(profile);
  useCargoRealtime(start, sound.notify);
  const query = useQuery({
    queryKey: ["loads", "range", start],
    queryFn: () => {
      const midnight = new Date();
      midnight.setHours(0, 0, 0, 0);
      return fetchLoadsSince(start, midnight.toISOString());
    },
  });
  return { ...query, days, sound };
}

/** Re-renders every 30s so wait timers stay current. */
export function useNow(intervalMs = 30000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), intervalMs);
    return () => clearInterval(t);
  }, [intervalMs]);
  return now;
}

/**
 * Shared presence room: each open modal announces its load so other Faturamento
 * screens show it locked until it is closed. Returns loadId -> user name (others only).
 */
export function useLoadLocks(openId: string | null, myName: string) {
  const [locks, setLocks] = useState<Record<string, string>>({});
  const key = useMemo(() => Math.random().toString(36).slice(2), []);
  const ch = useRef<RealtimeChannel | null>(null);
  const state = useRef({ load_id: openId, name: myName });
  state.current = { load_id: openId, name: myName };

  useEffect(() => {
    const channel = supabase.channel("cargo-locks", { config: { presence: { key } } });
    channel.on("presence", { event: "sync" }, () => {
      const st = channel.presenceState<{ load_id: string | null; name: string }>();
      const m: Record<string, string> = {};
      for (const [k, arr] of Object.entries(st)) {
        if (k === key) continue;
        for (const p of arr) if (p.load_id) m[p.load_id] = p.name;
      }
      setLocks(m);
    });
    channel.subscribe((status) => {
      if (status === "SUBSCRIBED") void channel.track(state.current);
    });
    ch.current = channel;
    return () => {
      ch.current = null;
      supabase.removeChannel(channel);
    };
  }, [key]);

  useEffect(() => {
    void ch.current?.track({ load_id: openId, name: myName });
  }, [openId, myName]);

  return locks;
}

/**
 * Optimistic load update: the screen changes on click, the database write runs in
 * the background and the cache is rolled back if it fails. Realtime keeps other screens in sync.
 */
export function useUpdateLoad() {
  const qc = useQueryClient();
  return (load: CargoLoad, patch: LoadPatch, event: string, profile: Profile, details?: string) => {
    const full = buildLoadPatch(load, patch);
    const before = qc.getQueriesData<CargoLoad[]>({ queryKey: ["loads"] });
    qc.setQueriesData<CargoLoad[]>({ queryKey: ["loads"] }, (old) =>
      old?.map((l) => (l.id === load.id ? { ...l, ...full } : l)),
    );
    return updateLoad(load, patch, event, profile, details, full)
      .then(() => {
        // O evento do realtime confirma a gravação; não dispute a tela com outra leitura completa.
        if (["plate", "pallets", "load_date", "deleted_at"].some((field) => field in patch)) {
          void qc.invalidateQueries({ queryKey: ["plate-history"] });
        }
      })
      .catch((e: unknown) => {
        before.forEach(([key, data]) => qc.setQueryData(key, data));
        throw e;
      });
  };
}
