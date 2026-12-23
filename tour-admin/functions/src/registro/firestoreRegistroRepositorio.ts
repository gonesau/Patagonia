import { FieldValue, Timestamp } from "firebase-admin/firestore";
import { HttpsError } from "firebase-functions/v2/https";
import { adminDb } from "../shared/firebaseAdmin.js";
import {
  camposConsultaIdentidad,
  coincideCredenciales,
  esCandidatoActivo,
  esFechaNacimientoValida,
  filtrarParchesSobreVacios,
  tourAdmiteRegistro,
  variantesDuiAlmacenado,
  type IdentificadorParseado,
} from "../domain/registroIdentidad.js";
import type { CuentaBancariaPublica } from "../domain/opcionesPago.js";
import type {
  CrearVagoInput,
  InscripcionActivaDoc,
  RegistroLinkDoc,
  RegistroRepositorio,
  TourRegistroDoc,
  VagoRegistroDoc,
} from "./registroLinkCore.js";
import { aCandidato, montoAcordadoInicial } from "./registroLinkCore.js";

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
    contactoEmergenciaRelacion: texto(data.contactoEmergenciaRelacion),
    contactoEmergenciaTel: texto(data.contactoEmergenciaTel),
    restriccionesMedicas: texto(data.restriccionesMedicas),
  };
}

async function buscarPorCampo(campo: string, valor: string): Promise<VagoRegistroDoc[]> {
  const snapshot = await adminDb.collection("vagos").where(campo, "==", valor).limit(10).get();
  return snapshot.docs.map((item) => aVago(item.id, item.data()));
}

function aInscripcion(id: string, data: FirebaseFirestore.DocumentData): InscripcionActivaDoc {
  return { id, vagoId: String(data.vagoId ?? ""), estado: String(data.estado ?? "inscrito") };
}

function aTour(id: string, data: FirebaseFirestore.DocumentData): TourRegistroDoc | null {
  const fechaInicio = asDate(data.fechaInicio);
  if (!fechaInicio) {
    return null;
  }
  return {
    id,
    nombre: String(data.nombre ?? "Tour"),
    fechaInicio,
    cupoMaximo: Number(data.cupoMaximo ?? 0),
    cancelado: data.cancelado === true,
    eliminado: data.activo === false || data.eliminadoDefinitivamente === true,
    precioVenta: montoAcordadoInicial(data.precioVenta),
    linkPagoWompi: texto(data.linkPagoWompi),
  };
}

export const firestoreRegistroRepositorio: RegistroRepositorio = {
  async obtenerTour(tourId) {
    const snapshot = await adminDb.collection("tours").doc(tourId).get();
    return snapshot.exists ? aTour(snapshot.id, snapshot.data() ?? {}) : null;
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
    const snapshot = await links().where("tourId", "==", tourId).orderBy("creadoEn", "desc").limit(50).get();
    return snapshot.docs
      .map((item) => aLink(item.id, item.data()))
      .sort((left, right) => right.creadoEn.getTime() - left.creadoEn.getTime());
  },

  async revocarLink(token) {
    const ref = links().doc(token);
    await adminDb.runTransaction(async (tx) => {
      const snap = await tx.get(ref);
      if (!snap.exists || snap.data()?.estado !== "pendiente") {
        throw new HttpsError("failed-precondition", "Solo se puede revocar un link pendiente.");
      }
      tx.update(ref, { estado: "revocado" });
    });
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
    return snapshot.docs.map((item) => aInscripcion(item.id, item.data()));
  },

  async obtenerInscripcion(tourId, inscripcionId) {
    const snapshot = await adminDb
      .collection("tours")
      .doc(tourId)
      .collection("inscripciones")
      .doc(inscripcionId)
      .get();
    return snapshot.exists ? aInscripcion(snapshot.id, snapshot.data() ?? {}) : null;
  },

  async ejecutarCompletar(input) {
    return adminDb.runTransaction((tx) => completarEnTransaccion(tx, input));
  },
};

type Transaccion = FirebaseFirestore.Transaction;
type EntradaCompletar = Parameters<RegistroRepositorio["ejecutarCompletar"]>[0];
type PlanExistente = Extract<EntradaCompletar["plan"], { tipo: "inscribir_existente" }>;

interface VagoInscrito {
  vagoId: string;
  nombre: string;
  email: string;
  telefono: string;
}

function fechaNacimientoADate(valor: string, ahora: Date): Date {
  if (!esFechaNacimientoValida(valor, ahora)) {
    throw new Error("DATOS_INVALIDOS");
  }
  return new Date(`${valor}T00:00:00.000Z`);
}

function parchesParaFirestore(parches: Record<string, string>, ahora: Date): FirebaseFirestore.DocumentData {
  const { fechaNacimiento, ...resto } = parches;
  return {
    ...resto,
    ...(fechaNacimiento ? { fechaNacimiento: fechaNacimientoADate(fechaNacimiento, ahora) } : {}),
  };
}

async function leerLinkPendiente(tx: Transaccion, token: string): Promise<FirebaseFirestore.DocumentReference> {
  const linkRef = links().doc(token);
  const linkSnap = await tx.get(linkRef);
  if (!linkSnap.exists || linkSnap.data()?.estado !== "pendiente") {
    throw new Error("TOKEN_USADO");
  }
  return linkRef;
}

async function leerTourAdmisible(tx: Transaccion, tourId: string, ahora: Date): Promise<TourRegistroDoc> {
  const tourSnap = await tx.get(adminDb.collection("tours").doc(tourId));
  const tour = tourSnap.exists ? aTour(tourSnap.id, tourSnap.data() ?? {}) : null;
  if (!tour || !tourAdmiteRegistro(tour, ahora)) {
    throw new Error("TOUR_NO_DISPONIBLE");
  }
  return tour;
}

interface ConsultaUnicidad {
  campo: string;
  valor: string;
}

function consultasDeUnicidad(identidad: { dui?: string; email?: string }): ConsultaUnicidad[] {
  const porDui = identidad.dui
    ? variantesDuiAlmacenado(identidad.dui).flatMap((valor) => [
        { campo: "duiNormalizado", valor },
        { campo: "dui", valor },
      ])
    : [];
  const porEmail = identidad.email
    ? [
        { campo: "emailNormalizado", valor: identidad.email },
        { campo: "email", valor: identidad.email },
      ]
    : [];
  return [...porDui, ...porEmail];
}

// DUI y correo se verifican por separado y sin depender del identificador principal. Ambos casos fallan con el mismo
// codigo para que la respuesta no revele cual de los dos datos pertenece a otra persona. Son consultas de igualdad
// sobre un solo campo: Firestore las resuelve con indices automaticos, sin indice compuesto.
async function asegurarUnicidadDeIdentidad(
  tx: Transaccion,
  identidad: { dui?: string; email?: string },
): Promise<void> {
  const consultas = consultasDeUnicidad(identidad);
  const resultados = await Promise.all(
    consultas.map((item) => tx.get(adminDb.collection("vagos").where(item.campo, "==", item.valor).limit(5))),
  );
  const existeActivo = resultados.some((resultado) =>
    resultado.docs.some((doc) => esCandidatoActivo(aCandidato(aVago(doc.id, doc.data())))),
  );
  if (existeActivo) {
    throw new Error("REQUIERE_CONFIRMACION");
  }
}

async function vincularVagoExistente(
  tx: Transaccion,
  plan: PlanExistente,
  activas: FirebaseFirestore.QueryDocumentSnapshot[],
  ahora: Date,
): Promise<VagoInscrito> {
  const vagoRef = adminDb.collection("vagos").doc(plan.vagoId);
  const vagoSnap = await tx.get(vagoRef);
  const data = vagoSnap.data();
  if (!vagoSnap.exists || !data) {
    throw new Error("VINCULACION_FALLIDA");
  }
  const vago = aVago(vagoSnap.id, data);
  const candidato = aCandidato(vago);
  const sigueVigente = esCandidatoActivo(candidato) && coincideCredenciales(candidato, plan.credenciales);
  if (!sigueVigente) {
    throw new Error("VINCULACION_FALLIDA");
  }
  if (activas.some((item) => item.data().vagoId === plan.vagoId)) {
    throw new Error("YA_INSCRITO");
  }
  const parches = filtrarParchesSobreVacios(data, plan.parches);
  if (Object.keys(parches).length > 0) {
    tx.update(vagoRef, parchesParaFirestore(parches, ahora));
  }
  return {
    vagoId: plan.vagoId,
    nombre: `${vago.nombre} ${vago.apellido}`.trim(),
    email: parches.email ?? vago.email ?? "",
    telefono: parches.telefono ?? vago.telefono ?? "",
  };
}

async function crearVagoNuevo(tx: Transaccion, datos: CrearVagoInput | undefined, ahora: Date): Promise<VagoInscrito> {
  if (!datos) {
    throw new Error("DATOS_INVALIDOS");
  }
  await asegurarUnicidadDeIdentidad(tx, { dui: datos.duiNormalizado, email: datos.emailNormalizado });
  const vagoRef = adminDb.collection("vagos").doc();
  tx.set(vagoRef, documentoVago(datos, ahora));
  return {
    vagoId: vagoRef.id,
    nombre: `${datos.nombre} ${datos.apellido}`.trim(),
    email: datos.email ?? "",
    telefono: datos.telefono ?? "",
  };
}

async function completarEnTransaccion(
  tx: Transaccion,
  input: EntradaCompletar,
): Promise<{ vagoId: string; inscripcionId: string }> {
  const linkRef = await leerLinkPendiente(tx, input.token);
  const tour = await leerTourAdmisible(tx, input.tourId, input.ahora);
  const inscripcionesRef = adminDb.collection("tours").doc(input.tourId).collection("inscripciones");
  const inscripcionesSnap = await tx.get(inscripcionesRef);
  const activas = inscripcionesSnap.docs.filter((item) => item.data().estado !== "cancelado");
  if (activas.length >= tour.cupoMaximo) {
    throw new Error("SIN_CUPO");
  }

  const vago =
    input.plan.tipo === "inscribir_existente"
      ? await vincularVagoExistente(tx, input.plan, activas, input.ahora)
      : await crearVagoNuevo(tx, input.crearVago, input.ahora);

  const inscripcionRef = inscripcionesRef.doc();
  tx.set(inscripcionRef, {
    vagoId: vago.vagoId,
    vagoNombre: vago.nombre,
    vagoEmail: vago.email,
    vagoTelefono: vago.telefono,
    estado: "inscrito",
    montoTotal: tour.precioVenta ?? 0,
    montoCobrado: 0,
    montoDevuelto: 0,
    montoPagado: 0,
    estadoPago: "pendiente",
    inscritoEn: FieldValue.serverTimestamp(),
    inscritoPor: "registro_link",
    origen: "link_registro",
  });
  tx.update(linkRef, {
    estado: "usado",
    usadoEn: FieldValue.serverTimestamp(),
    vagoId: vago.vagoId,
    inscripcionId: inscripcionRef.id,
  });
  return { vagoId: vago.vagoId, inscripcionId: inscripcionRef.id };
}

function fusionarVagos(...grupos: VagoRegistroDoc[][]): VagoRegistroDoc[] {
  const unicos = new Map<string, VagoRegistroDoc>();
  for (const grupo of grupos) {
    for (const item of grupo) {
      unicos.set(item.id, item);
    }
  }
  return Array.from(unicos.values());
}

function documentoVago(datos: CrearVagoInput, ahora: Date): FirebaseFirestore.DocumentData {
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
    ...(datos.fechaNacimiento ? { fechaNacimiento: fechaNacimientoADate(datos.fechaNacimiento, ahora) } : {}),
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
