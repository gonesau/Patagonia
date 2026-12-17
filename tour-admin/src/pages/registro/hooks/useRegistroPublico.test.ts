// @vitest-environment jsdom
import { FirebaseError } from "firebase/app";
import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const mocks = vi.hoisted(() => ({
  consultar: vi.fn(),
  resolver: vi.fn(),
  completar: vi.fn(),
  httpsCallable: vi.fn(),
}));

vi.mock("firebase/functions", () => ({ httpsCallable: mocks.httpsCallable }));
vi.mock("@/services/firebase", () => ({ getFirebaseFunctions: () => ({}) }));

import { MENSAJE_PERFIL_EXISTENTE, MENSAJE_VINCULACION_FALLIDA } from "@/services/registroLinkService";
import { useRegistroPublico } from "./useRegistroPublico";

const TOKEN = "tok-1";
const DUI = "01234567-8";
const CORREO = "ana@mail.com";

function callableError(codigo: string): FirebaseError {
  return Object.assign(new FirebaseError("functions/failed-precondition", "Texto del servidor"), {
    details: { codigo },
  });
}

async function renderEnIdentidad() {
  const rendered = renderHook(() => useRegistroPublico(TOKEN));
  await waitFor(() => expect(rendered.result.current.paso).toBe("identidad"));
  return rendered;
}

type Rendered = Awaited<ReturnType<typeof renderEnIdentidad>>;

function escribirIdentidad(rendered: Rendered, dui = DUI, email = CORREO): void {
  act(() => {
    rendered.result.current.actualizarIdentidad("dui", dui);
    rendered.result.current.actualizarIdentidad("email", email);
  });
}

async function buscarPerfil(rendered: Rendered): Promise<void> {
  await act(async () => {
    await rendered.result.current.buscarPerfil();
  });
}

describe("useRegistroPublico", () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.clearAllMocks();
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    const callables: Record<string, ReturnType<typeof vi.fn>> = {
      consultarLinkRegistro: mocks.consultar,
      resolverIdentidadRegistro: mocks.resolver,
      completarRegistroLink: mocks.completar,
    };
    mocks.httpsCallable.mockImplementation((_functions: unknown, name: string) => callables[name]);
    mocks.consultar.mockResolvedValue({
      data: { usable: true, tourNombre: "Cascada", fechaInicioIso: "2027-01-10T12:00:00.000Z" },
    });
  });

  afterEach(cleanup);

  it("no consulta al servidor si falta el DUI o el correo", async () => {
    const rendered = await renderEnIdentidad();

    await buscarPerfil(rendered);

    expect(rendered.result.current.erroresIdentidad).toEqual({ dui: expect.any(String), email: expect.any(String) });
    expect(mocks.resolver).not.toHaveBeenCalled();
    expect(rendered.result.current.paso).toBe("identidad");
  });

  it("no consulta al servidor con un correo mal formado", async () => {
    const rendered = await renderEnIdentidad();
    escribirIdentidad(rendered, DUI, "ana@");

    await buscarPerfil(rendered);

    expect(rendered.result.current.erroresIdentidad.email).toBeDefined();
    expect(mocks.resolver).not.toHaveBeenCalled();
  });

  it("busca con DUI y correo a la vez y pasa a confirmar sin exponer datos del perfil", async () => {
    mocks.resolver.mockResolvedValue({ data: { resultado: "unico", previewNombre: "Ana L.", camposFaltantes: ["dui"] } });
    const rendered = await renderEnIdentidad();
    escribirIdentidad(rendered);

    await buscarPerfil(rendered);

    expect(mocks.resolver).toHaveBeenCalledWith({
      token: TOKEN,
      identificador: DUI,
      identificadorSecundario: CORREO,
    });
    expect(rendered.result.current.paso).toBe("confirmar");
    expect(rendered.result.current.camposFaltantes).toEqual(["dui"]);
    expect(JSON.stringify(rendered.result.current)).not.toContain("Ana L.");
  });

  it("sin perfil abre el formulario nuevo con DUI y correo precargados", async () => {
    mocks.resolver.mockResolvedValue({ data: { resultado: "ninguno" } });
    const rendered = await renderEnIdentidad();
    escribirIdentidad(rendered, "012345678", "ANA@Mail.com");

    await buscarPerfil(rendered);

    expect(rendered.result.current.paso).toBe("formulario");
    expect(rendered.result.current.modoFormulario).toBe("nuevo_perfil");
    expect(rendered.result.current.datos).toMatchObject({ dui: DUI, email: CORREO });
  });

  it("vincula enviando DUI y correo cuando el perfil esta completo", async () => {
    mocks.resolver.mockResolvedValue({ data: { resultado: "unico", camposFaltantes: [] } });
    mocks.completar.mockResolvedValue({ data: { ok: true, opcionesPago: { montoTotal: 25, cuentas: [] } } });
    const rendered = await renderEnIdentidad();
    escribirIdentidad(rendered);
    await buscarPerfil(rendered);

    await act(async () => {
      rendered.result.current.confirmarIdentidad();
    });

    await waitFor(() => expect(rendered.result.current.paso).toBe("exito"));
    expect(mocks.completar).toHaveBeenCalledWith(
      expect.objectContaining({
        token: TOKEN,
        decision: "enlazar",
        identificador: DUI,
        identificadorSecundario: CORREO,
      }),
    );
    expect(rendered.result.current.opcionesPago).toEqual({ montoTotal: 25, cuentas: [] });
  });

  it("ante VINCULACION_FALLIDA vuelve a identidad con el mensaje generico y conserva lo escrito", async () => {
    mocks.resolver.mockResolvedValue({ data: { resultado: "unico", camposFaltantes: [] } });
    mocks.completar.mockRejectedValue(callableError("VINCULACION_FALLIDA"));
    const rendered = await renderEnIdentidad();
    escribirIdentidad(rendered);
    await buscarPerfil(rendered);

    await act(async () => {
      rendered.result.current.confirmarIdentidad();
    });

    await waitFor(() => expect(rendered.result.current.paso).toBe("identidad"));
    expect(rendered.result.current.mensajeError).toBe(MENSAJE_VINCULACION_FALLIDA);
    expect(rendered.result.current.identidad).toEqual({ dui: DUI, email: CORREO });
    expect(rendered.result.current.isSubmitting).toBe(false);
  });

  it("ante REQUIERE_CONFIRMACION al crear vuelve a identidad con el mensaje generico y los datos escritos", async () => {
    mocks.completar.mockRejectedValue(callableError("REQUIERE_CONFIRMACION"));
    const rendered = await renderEnIdentidad();
    act(() => rendered.result.current.abrirFormularioNuevo());
    act(() => {
      rendered.result.current.actualizarCampo("nombre", "Ana");
      rendered.result.current.actualizarCampo("apellido", "Lopez");
      rendered.result.current.actualizarCampo("telefono", "7012-3456");
      rendered.result.current.actualizarCampo("email", CORREO);
      rendered.result.current.actualizarCampo("dui", DUI);
    });

    await act(async () => {
      rendered.result.current.enviarFormulario();
    });

    await waitFor(() => expect(rendered.result.current.paso).toBe("identidad"));
    expect(mocks.completar).toHaveBeenCalledWith(
      expect.objectContaining({ decision: "crear", identificador: CORREO }),
    );
    expect(rendered.result.current.mensajeError).toBe(MENSAJE_PERFIL_EXISTENTE);
    expect(rendered.result.current.identidad).toEqual({ dui: DUI, email: CORREO });
  });

  it("al crear sin correo ni DUI usa el telefono como identificador y no envia secundario", async () => {
    mocks.completar.mockResolvedValue({ data: { ok: true } });
    const rendered = await renderEnIdentidad();
    act(() => rendered.result.current.abrirFormularioNuevo());
    act(() => {
      rendered.result.current.actualizarCampo("nombre", "Ana");
      rendered.result.current.actualizarCampo("apellido", "Lopez");
      rendered.result.current.actualizarCampo("telefono", "7012-3456");
    });

    await act(async () => {
      rendered.result.current.enviarFormulario();
    });

    await waitFor(() => expect(rendered.result.current.paso).toBe("exito"));
    const payload = mocks.completar.mock.calls[0][0] as Record<string, unknown>;
    expect(payload).toMatchObject({ decision: "crear", identificador: "7012-3456" });
    expect(payload).not.toHaveProperty("identificadorSecundario");
  });

  it("permanece en el formulario y muestra el mensaje de negocio ante fallos que no son de verificacion", async () => {
    mocks.completar.mockRejectedValue(
      Object.assign(new FirebaseError("functions/failed-precondition", "No hay cupos disponibles para este tour."), {
        details: { codigo: "SIN_CUPO" },
      }),
    );
    const rendered = await renderEnIdentidad();
    act(() => rendered.result.current.abrirFormularioNuevo());
    act(() => {
      rendered.result.current.actualizarCampo("nombre", "Ana");
      rendered.result.current.actualizarCampo("apellido", "Lopez");
      rendered.result.current.actualizarCampo("telefono", "7012-3456");
    });

    await act(async () => {
      rendered.result.current.enviarFormulario();
    });

    await waitFor(() => expect(rendered.result.current.mensajeError).toBe("No hay cupos disponibles para este tour."));
    expect(rendered.result.current.paso).toBe("formulario");
  });
});
