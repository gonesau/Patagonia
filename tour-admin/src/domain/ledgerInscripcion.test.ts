import { describe, expect, it } from "vitest";
import {
  LedgerError,
  MOTIVO_DEVOLUCION_MIN_LENGTH,
  aplicarDevolucion,
  aplicarPago,
  calcularNetoCaja,
  normalizarSaldosInscripcion,
  remanenteDevolviblePago,
  resolverEstadoPago,
  saldoPendiente,
  validarCambioMontoAcordado,
  validarMotivoDevolucion,
  validarRegistroDevolucion,
  validarRegistroPago,
} from "@/domain/ledgerInscripcion";

describe("ledgerInscripcion", () => {
  it("trata una inscripción sin montoCobrado como cobro bruto histórico", () => {
    const saldos = normalizarSaldosInscripcion({ montoTotal: 100, montoPagado: 40 });
    expect(saldos).toEqual({
      montoCobrado: 40,
      montoDevuelto: 0,
      montoPagado: 40,
      estadoPago: "parcial",
    });
  });

  it("calcula el neto como cobrado menos devuelto y puede revertir un pago completo", () => {
    const despuesPago = aplicarPago({ montoTotal: 80, montoPagado: 50 }, 30);
    expect(despuesPago.estadoPago).toBe("completo");

    const despuesDevolucion = aplicarDevolucion({ ...despuesPago, montoTotal: 80 }, 80);
    expect(despuesDevolucion).toEqual({
      montoCobrado: 80,
      montoDevuelto: 80,
      montoPagado: 0,
      estadoPago: "pendiente",
    });
  });

  it("rechaza un pago en inscripción cancelada y un monto mayor al saldo", () => {
    expect(() => validarRegistroPago({ montoTotal: 50, montoPagado: 10, estado: "cancelado" }, 10)).toThrow(
      LedgerError,
    );
    expect(() => validarRegistroPago({ montoTotal: 50, montoPagado: 40 }, 20)).toThrow(LedgerError);
  });

  it("exige motivo y no deja devolver más que el neto ni que el remanente del pago parcial", () => {
    expect(() => validarMotivoDevolucion("corto")).toThrow(LedgerError);
    expect(validarMotivoDevolucion("  El cliente no pudo viajar  ").length).toBeGreaterThanOrEqual(
      MOTIVO_DEVOLUCION_MIN_LENGTH,
    );

    expect(() =>
      validarRegistroDevolucion({ montoTotal: 100, montoPagado: 30 }, 40, "Canceló y se le reintegra el anticipo"),
    ).toThrow(LedgerError);

    const saldos = validarRegistroDevolucion(
      { montoTotal: 100, montoPagado: 30 },
      15,
      "Se devuelve solo el anticipo parcial",
      remanenteDevolviblePago(20, 0),
    );
    expect(saldos.montoPagado).toBe(15);
    expect(saldos.estadoPago).toBe("parcial");
    expect(calcularNetoCaja(30, 15)).toBe(15);
  });

  it("resuelve estados con tolerancia de centavos", () => {
    expect(resolverEstadoPago(0, 100)).toBe("pendiente");
    expect(resolverEstadoPago(99.995, 100)).toBe("completo");
    expect(resolverEstadoPago(10, 100)).toBe("parcial");
  });

  describe("validarCambioMontoAcordado", () => {
    it("asigna el monto a una inscripción por link creada con monto 0 y habilita saldo", () => {
      const cambio = validarCambioMontoAcordado({ montoTotal: 0, montoPagado: 0 }, 45);
      expect(cambio.montoTotal).toBe(45);
      expect(cambio.estadoPago).toBe("pendiente");
      expect(saldoPendiente({ montoTotal: cambio.montoTotal, montoPagado: cambio.montoPagado })).toBe(45);
    });

    it("recalcula el estado de pago cuando el nuevo monto iguala lo cobrado", () => {
      const cambio = validarCambioMontoAcordado({ montoTotal: 100, montoPagado: 60 }, 60);
      expect(cambio.estadoPago).toBe("completo");
    });

    it("rechaza un monto menor al neto ya cobrado", () => {
      expect(() => validarCambioMontoAcordado({ montoTotal: 100, montoPagado: 60 }, 50)).toThrow(LedgerError);
    });

    it("rechaza montos negativos o no numéricos", () => {
      expect(() => validarCambioMontoAcordado({ montoTotal: 0 }, -1)).toThrow(LedgerError);
      expect(() => validarCambioMontoAcordado({ montoTotal: 0 }, Number.NaN)).toThrow(LedgerError);
    });

    it("rechaza cambios en inscripciones canceladas", () => {
      expect(() => validarCambioMontoAcordado({ montoTotal: 10, estado: "cancelado" }, 20)).toThrow(LedgerError);
    });
  });
});
