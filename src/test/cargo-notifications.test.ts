import { describe, expect, it, vi } from "vitest";
import {
  cargoNotificationForEvent,
  playCargoSound,
} from "@/hooks/use-cargo-notifications";
import type { CargoLoad } from "@/lib/cargo";

const load: CargoLoad = {
  id: "carga-1",
  load_date: "2026-12-17",
  load_number: "45",
  origin: "B0AC",
  destination: "SPAL - CASCAVEL",
  destination_code: "BFBO",
  carrier: "Ritmo",
  plate: "GHE1B55",
  dt: "107038489",
  pallets: 26,
  invoice_numbers: null,
  product_order: null,
  pallet_order: null,
  status: "pendente",
  corte_reason: null,
  cte_requested_at: null,
  cte_received_at: null,
  wait_started_at: "2026-12-17T12:00:00Z",
  status_changed_at: "2026-12-17T12:00:00Z",
  finalized_at: null,
  source: "texto",
  created_at: "2026-12-17T12:00:00Z",
};

describe("avisos sonoros entre Remessa e Faturamento", () => {
  it("avisa o Faturamento quando a Remessa importa uma carga nova", () => {
    expect(cargoNotificationForEvent("faturamento", "INSERT", load, {})).toBe("imported");
    expect(cargoNotificationForEvent("faturamento", "INSERT", { ...load, source: "MB" }, {})).toBe("imported");
    expect(cargoNotificationForEvent("remessa", "INSERT", load, {})).toBeNull();
  });

  it("também avisa quando a importação da Remessa vincula uma carga prevista na agenda", () => {
    const next = { ...load, source: "agenda", status: "pendente" };
    expect(cargoNotificationForEvent("faturamento", "UPDATE", next, { status: "pendente_remessa" }))
      .toBe("imported");
    expect(cargoNotificationForEvent("faturamento", "INSERT", next, {})).toBeNull();
  });

  it("avisa a Remessa somente quando um erro é marcado ou seu motivo muda", () => {
    const next = { ...load, status: "corte", corte_reason: "Carga com erro" };
    expect(cargoNotificationForEvent("remessa", "UPDATE", next, load)).toBe("error");
    expect(cargoNotificationForEvent("remessa", "UPDATE", next, next)).toBeNull();
    expect(cargoNotificationForEvent("faturamento", "UPDATE", next, load)).toBeNull();
    expect(cargoNotificationForEvent("remessa", "UPDATE", next, { ...next, corte_reason: "Corte" }))
      .toBe("error");
  });

  it("emite notas diferentes para importação e erro", () => {
    const oscillator = {
      type: "",
      frequency: { setValueAtTime: vi.fn() },
      connect: vi.fn(),
      start: vi.fn(),
      stop: vi.fn(),
    };
    const gain = {
      gain: {
        setValueAtTime: vi.fn(),
        exponentialRampToValueAtTime: vi.fn(),
      },
      connect: vi.fn(),
    };
    const context = {
      currentTime: 1,
      destination: {},
      createOscillator: vi.fn(() => oscillator),
      createGain: vi.fn(() => gain),
    } as unknown as AudioContext;

    playCargoSound(context, "imported");
    playCargoSound(context, "error");

    expect(oscillator.start).toHaveBeenCalledTimes(4);
    expect(oscillator.frequency.setValueAtTime).toHaveBeenNthCalledWith(1, 660, 1);
    expect(oscillator.frequency.setValueAtTime).toHaveBeenNthCalledWith(3, 260, 1);
  });
});
