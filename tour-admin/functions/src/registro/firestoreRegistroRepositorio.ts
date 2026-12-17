import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../shared/firebaseAdmin.js";
import { camposConsultaIdentidad, type IdentificadorParseado } from "../domain/registroIdentidad.js";
import type { CuentaBancariaPublica } from "../domain/opcionesPago.js";
import type {
  CrearVagoInput,
  InscripcionActivaDoc,
  RegistroLinkDoc,
  RegistroRepositorio,
  TourRegistroDoc,
  VagoRegistroDoc,
} from "./registroLinkCore.js";
import { montoAcordadoInicial } from "./registroLinkCore.js";

const links = () => adminDb.collection("registro_links");
const MAX_CUENTAS_PUBLICAS = 10;

function aCuentaPublica(data: FirebaseFirestore.DocumentData): CuentaBancariaPublica[] {
  const banco = texto(data.banco);
  const titular = texto(data.titular);
  const numeroCuenta = texto(data.numeroCuenta);
  if (!banco || !titular || !numeroCuenta) {
    return [];
  }
  return [{ banco, titular, numeroCuenta, tipoCuenta: data.tipoCuenta === "corriente" ? "corriente" : "ahorro" }];
}

function asDate(value: unknown): Date | null {
  if (value instanceof Timestamp) {
    return value.toDate();
  }
  if (value instanceof Date) {
    return value;
  }
  return null;
}

function texto(value: unknown): string | undefined {
  return typeof value === "string" && value.trim() ? value.trim() : undefined;
}

function aLink(id: string, data: FirebaseFirestore.DocumentData): RegistroLinkDoc {
  return {
    token: id,
    tourId: String(data.tourId ?? ""),
    estado: data.estado === "usado" || data.estado === "revocado" ? data.estado : "pendiente",
    expiraEn: asDate(data.expiraEn) ?? new Date(0),
    creadoPor: String(data.creadoPor ?? ""),
    creadoEn: asDate(data.creadoEn) ?? new Date(0),
    usadoEn: asDate(data.usadoEn) ?? undefined,
    vagoId: texto(data.vagoId),
    inscripcionId: texto(data.inscripcionId),
  };
}

function aVago(id: string, data: FirebaseFirestore.DocumentData): VagoRegistroDoc {
  return {
    id,
    nombre: String(data.nombre ?? ""),
    apellido: String(data.apellido ?? ""),
    email: texto(data.email),
    telefono: texto(data.telefono),
    telefonoWhatsapp: texto(data.telefonoWhatsapp),
    dui: texto(data.dui),
    genero: texto(data.genero),
    activo: data.activo !== false,
    eliminadoDefinitivamente: data.eliminadoDefinitivamente === true,
    fechaNacimientoPresente: Boolean(data.fechaNacimiento),
    contactoEmergenciaNombre: texto(data.contactoEmergenciaNombre),
    contactoEmergenciaTel: texto(data.contactoEmergenciaTel),
    restriccionesMedicas: texto(data.restriccionesMedicas),
  };
}

async function buscarPorCampo(campo: string, valor: string): Promise<VagoRegistroDoc[]> {
  const snapshot = await adminDb.collection("vagos").where(campo, "==", valor).limit(10).get();
  return snapshot.docs.map((item) => aVago(item.id, item.data()));
}

export const firestoreRegistroRepositorio: RegistroRepositorio = {
  async obtenerTour(tourId) {
    const snapshot = await adminDb.collection("tours").doc(tourId).get();
    if (!snapshot.exists) {
      return null;
    }
    const data = snapshot.data() ?? {};
    const fechaInicio = asDate(data.fechaInicio);
    if (!fechaInicio) {
      return null;
    }
    return {
      id: snapshot.id,
      nombre: String(data.nombre ?? "Tour"),
      fechaInicio,
      cupoMaximo: Number(data.cupoMaximo ?? 0),
      cancelado: data.cancelado === true,
      precioVenta: montoAcordadoInicial(data.precioVenta),
      linkPagoWompi: texto(data.linkPagoWompi),
    } satisfies TourRegistroDoc;
  },

  async obtenerDatosPago() {
    const [cuentasSnap, configSnap] = await Promise.all([
      adminDb.collection("cuentasBancarias").where("activo", "==", true).orderBy("banco").limit(MAX_CUENTAS_PUBLICAS).get(),
      adminDb.collection("configuracion_pagos").doc("general").get(),
    ]);
    return {
      cuentas: cuentasSnap.docs.flatMap((item) => aCuentaPublica(item.data())),
      instruccionesEfectivo: texto(configSnap.data()?.instruccionesEfectivo),
    };
  },

  async guardarPreferenciaPago(input) {
    await adminDb
      .collection("tours")
      .doc(input.tourId)
      .collection("inscripciones")
      .doc(input.inscripcionId)
      .update({ metodoPagoPreferido: input.metodo, metodoPagoPreferidoEn: FieldValue.serverTimestamp() });
  },

  async crearLink(doc) {
    await links().doc(doc.token).set({
      tourId: doc.tourId,
      estado: doc.estado,
      expiraEn: Timestamp.fromDate(doc.expiraEn),
      creadoPor: doc.creadoPor,
      creadoEn: Timestamp.fromDate(doc.creadoEn),
    });
  },

  async obtenerLink(token) {
    const snapshot = await links().doc(token).get();
    if (!snapshot.exists) {
      return null;
    }
    return aLink(snapshot.id, snapshot.data() ?? {});
  },

  async listarLinks(tourId) {
    const snapshot = await links().where("tourId", "==", tourId).limit(50).get();
    return snapshot.docs
      .map((item) => aLink(item.id, item.data()))
      .sort((left, right) => right.creadoEn.getTime() - left.creadoEn.getTime());
  },

  async revocarLink(token) {
    await links().doc(token).update({ estado: "revocado" });
  },

  async buscarCandidatos(identificador: IdentificadorParseado) {
    const consultas = camposConsultaIdentidad(identificador.tipo).map((campo) =>
      buscarPorCampo(campo, identificador.valor),
    );
    const grupos = await Promise.all(consultas);
    return fusionarVagos(...grupos);
  },

  async listarInscripciones(tourId) {
    const snapshot = await adminDb.collection("tours").doc(tourId).collection("inscripciones").get();
    return snapshot.docs.map((item) => {
      const data = item.data();
      return {
        id: item.id,
        vagoId: String(data.vagoId ?? ""),
        estado: String(data.estado ?? "inscrito"),
      } satisfies InscripcionActivaDoc;
    });
  },

  async ejecutarCompletar(input) {
    return adminDb.runTransaction(async (tx) => {
      const linkRef = links().doc(input.token);
      const linkSnap = await tx.get(linkRef);
      const linkData = linkSnap.data();
      if (!linkSnap.exists || linkData?.estado !== "pendiente") {
        throw new Error("TOKEN_USADO");
      }
      const tourRef = adminDb.collection("tours").doc(input.tourId);
      const tourSnap = await tx.get(tourRef);
      const tourData = tourSnap.data();
      if (!tourSnap.exists || tourData?.cancelado === true) {
        throw new Error("TOUR_NO_DISPONIBLE");
      }
      const inscripcionesRef = tourRef.collection("inscripciones");
      const inscripcionesSnap = await tx.get(inscripcionesRef);
      const activas = inscripcionesSnap.docs.filter((item) => item.data().estado !== "cancelado");
      const cupoMaximo = Number(tourData?.cupoMaximo ?? 0);
      if (activas.length >= cupoMaximo) {
        throw new Error("SIN_CUPO");
      }

      let vagoId = "";
      let vagoNombre = "";
      let vagoEmail = "";
      let vagoTelefono = "";

      if (input.plan.tipo === "inscribir_existente") {
        vagoId = input.plan.vagoId;
        const vagoRef = adminDb.collection("vagos").doc(vagoId);
        const vagoSnap = await tx.get(vagoRef);
        if (!vagoSnap.exists) {
          throw new Error("DATOS_INVALIDOS");
        }
        const vago = aVago(vagoSnap.id, vagoSnap.data() ?? {});
        if (activas.some((item) => item.data().vagoId === vagoId)) {
          throw new Error("YA_INSCRITO");
        }
        if (Object.keys(input.plan.parches).length > 0) {
          const { fechaNacimiento, ...resto } = input.plan.parches;
          tx.update(vagoRef, {
            ...resto,
            ...(fechaNacimiento ? { fechaNacimiento: new Date(fechaNacimiento) } : {}),
          });
        }
        vagoNombre = `${vago.nombre} ${vago.apellido}`.trim();
        vagoEmail = input.plan.parches.email ?? vago.email ?? "";
        vagoTelefono = input.plan.parches.telefono ?? vago.telefono ?? "";
      } else {
        if (!input.crearVago) {
          throw new Error("DATOS_INVALIDOS");
        }
        const dui = input.crearVago.duiNormalizado;
        if (dui) {
          const duiSnap = await tx.get(adminDb.collection("vagos").where("duiNormalizado", "==", dui).limit(1));
          if (!duiSnap.empty) {
            throw new Error("DUI_EN_USO");
          }
        }
        const email = input.crearVago.emailNormalizado;
        if (email) {
          const emailSnap = await tx.get(adminDb.collection("vagos").where("email", "==", email).limit(1));
          if (!emailSnap.empty) {
            throw new Error("EMAIL_EN_USO");
          }
        }
        const vagoRef = adminDb.collection("vagos").doc();
        tx.set(vagoRef, documentoVago(input.crearVago));
        vagoId = vagoRef.id;
        vagoNombre = `${input.crearVago.nombre} ${input.crearVago.apellido}`.trim();
        vagoEmail = input.crearVago.email ?? "";
        vagoTelefono = input.crearVago.telefono ?? "";
      }

      const inscripcionRef = inscripcionesRef.doc();
      tx.set(inscripcionRef, {
        vagoId,
        vagoNombre,
        vagoEmail,
        vagoTelefono,
        estado: "inscrito",
        montoTotal: montoAcordadoInicial(tourData?.precioVenta),
        montoPagado: 0,
        estadoPago: "pendiente",
        inscritoEn: FieldValue.serverTimestamp(),
        inscritoPor: "registro_link",
        origen: "link_registro",
      });
      tx.update(linkRef, {
        estado: "usado",
        usadoEn: FieldValue.serverTimestamp(),
        vagoId,
        inscripcionId: inscripcionRef.id,
      });
      return { vagoId, inscripcionId: inscripcionRef.id };
    });
  },
};

function fusionarVagos(...grupos: VagoRegistroDoc[][]): VagoRegistroDoc[] {
  const unicos = new Map<string, VagoRegistroDoc>();
  for (const grupo of grupos) {
    for (const item of grupo) {
      unicos.set(item.id, item);
    }
  }
  return Array.from(unicos.values());
}

function documentoVago(datos: CrearVagoInput): FirebaseFirestore.DocumentData {
  return {
    nombre: datos.nombre,
    apellido: datos.apellido,
    ...(datos.email ? { email: datos.email, emailNormalizado: datos.emailNormalizado } : {}),
    ...(datos.telefono ? { telefono: datos.telefono, telefonoNormalizado: datos.telefonoNormalizado } : {}),
    ...(datos.telefonoWhatsapp
      ? { telefonoWhatsapp: datos.telefonoWhatsapp, telefonoWhatsappNormalizado: datos.telefonoWhatsappNormalizado }
      : {}),
    ...(datos.dui ? { dui: datos.dui, duiNormalizado: datos.duiNormalizado } : {}),
    ...(datos.genero ? { genero: datos.genero } : {}),
    ...(datos.fechaNacimiento ? { fechaNacimiento: new Date(datos.fechaNacimiento) } : {}),
    ...(datos.contactoEmergenciaNombre ? { contactoEmergenciaNombre: datos.contactoEmergenciaNombre } : {}),
    ...(datos.contactoEmergenciaRelacion ? { contactoEmergenciaRelacion: datos.contactoEmergenciaRelacion } : {}),
    ...(datos.contactoEmergenciaTel ? { contactoEmergenciaTel: datos.contactoEmergenciaTel } : {}),
    ...(datos.restriccionesMedicas ? { restriccionesMedicas: datos.restriccionesMedicas } : {}),
    searchPrefixes: datos.searchPrefixes,
    activo: true,
    creadoPor: "registro_link",
    creadoEn: FieldValue.serverTimestamp(),
  };
}
