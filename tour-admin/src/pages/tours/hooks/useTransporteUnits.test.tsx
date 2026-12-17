// @vitest-environment jsdom
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { renderHook, waitFor } from "@testing-library/react";
import type { ReactNode } from "react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { Transporte } from "@/types/transporte.types";

const mocks = vi.hoisted(() => ({ list: vi.fn() }));

vi.mock("@/services/transporteService", () => ({ transporteService: { list: mocks.list } }));
vi.mock("@/services/categoriasCompraService", () => ({ categoriasCompraService: {} }));
vi.mock("@/services/estadosGuiaService", () => ({ estadosGuiaService: {} }));
vi.mock("@/services/guiasService", () => ({ guiasService: {} }));
vi.mock("@/services/metodosPagoService", () => ({ metodosPagoService: {} }));
vi.mock("@/services/nivelesExperienciaService", () => ({ nivelesExperienciaService: {} }));
vi.mock("@/services/plantillasService", () => ({ plantillasService: {} }));
vi.mock("@/services/relacionesEmergenciaService", () => ({ relacionesEmergenciaService: {} }));
vi.mock("@/services/terrenosService", () => ({ terrenosService: {} }));
vi.mock("@/services/tiposVehiculoService", () => ({ tiposVehiculoService: {} }));

import { useTransporteQuery } from "@/hooks/queries/useCatalogQueries";
import { useTransporteUnits } from "./useTransporteUnits";

const unit = { id: "t1", placa: "P-123", activo: true } as Transporte;

function createWrapper() {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return function Wrapper({ children }: { children: ReactNode }) {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>;
  };
}

describe("useTransporteQuery", () => {
  beforeEach(() => {
    mocks.list.mockReset();
    mocks.list.mockResolvedValue([unit]);
  });

  it("does not fetch while it is disabled", () => {
    const { result } = renderHook(() => useTransporteQuery(false), { wrapper: createWrapper() });

    expect(result.current.fetchStatus).toBe("idle");
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("fetches when it is enabled", async () => {
    const { result } = renderHook(() => useTransporteQuery(true), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current.data).toEqual([unit]));
    expect(mocks.list).toHaveBeenCalledTimes(1);
  });
});

describe("useTransporteUnits", () => {
  beforeEach(() => {
    mocks.list.mockReset();
    mocks.list.mockResolvedValue([unit]);
  });

  it("returns an empty catalog and never queries without transport permission", async () => {
    const { result } = renderHook(() => useTransporteUnits(false), { wrapper: createWrapper() });

    await Promise.resolve();

    expect(result.current).toEqual([]);
    expect(mocks.list).not.toHaveBeenCalled();
  });

  it("returns a stable empty reference while nothing is loaded", () => {
    const { result, rerender } = renderHook(() => useTransporteUnits(false), { wrapper: createWrapper() });
    const firstResult = result.current;

    rerender();

    expect(result.current).toBe(firstResult);
  });

  it("loads the transport units when the caller is allowed", async () => {
    const { result } = renderHook(() => useTransporteUnits(true), { wrapper: createWrapper() });

    await waitFor(() => expect(result.current).toEqual([unit]));
    expect(mocks.list).toHaveBeenCalledTimes(1);
  });
});
