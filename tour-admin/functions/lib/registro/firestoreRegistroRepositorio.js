"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.firestoreRegistroRepositorio = void 0;
const firestore_1 = require("firebase-admin/firestore");
const firebaseAdmin_js_1 = require("../shared/firebaseAdmin.js");
const registroIdentidad_js_1 = require("../domain/registroIdentidad.js");
const registroLinkCore_js_1 = require("./registroLinkCore.js");
const links = () => firebaseAdmin_js_1.adminDb.collection("registro_links");
function asDate(value) {
    if (value instanceof firestore_1.Timestamp) {
        return value.toDate();
    }
    if (value instanceof Date) {
        return value;
    }
    return null;
}
function texto(value) {
    return typeof value === "string" && value.trim() ? value.trim() : undefined;
}
function aLink(id, data) {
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
function aVago(id, data) {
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
async function buscarPorCampo(campo, valor) {
    const snapshot = await firebaseAdmin_js_1.adminDb.collection("vagos").where(campo, "==", valor).limit(10).get();
    return snapshot.docs.map((item) => aVago(item.id, item.data()));
}
exports.firestoreRegistroRepositorio = {
    async obtenerTour(tourId) {
        const snapshot = await firebaseAdmin_js_1.adminDb.collection("tours").doc(tourId).get();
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
            precioVenta: (0, registroLinkCore_js_1.montoAcordadoInicial)(data.precioVenta),
        };
    },
    async crearLink(doc) {
        await links().doc(doc.token).set({
            tourId: doc.tourId,
            estado: doc.estado,
            expiraEn: firestore_1.Timestamp.fromDate(doc.expiraEn),
            creadoPor: doc.creadoPor,
            creadoEn: firestore_1.Timestamp.fromDate(doc.creadoEn),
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
    async buscarCandidatos(identificador) {
        const consultas = (0, registroIdentidad_js_1.camposConsultaIdentidad)(identificador.tipo).map((campo) => buscarPorCampo(campo, identificador.valor));
        const grupos = await Promise.all(consultas);
        return fusionarVagos(...grupos);
    },
    async listarInscripciones(tourId) {
        const snapshot = await firebaseAdmin_js_1.adminDb.collection("tours").doc(tourId).collection("inscripciones").get();
        return snapshot.docs.map((item) => {
            const data = item.data();
            return {
                id: item.id,
                vagoId: String(data.vagoId ?? ""),
                estado: String(data.estado ?? "inscrito"),
            };
        });
    },
    async ejecutarCompletar(input) {
        return firebaseAdmin_js_1.adminDb.runTransaction(async (tx) => {
            const linkRef = links().doc(input.token);
            const linkSnap = await tx.get(linkRef);
            const linkData = linkSnap.data();
            if (!linkSnap.exists || linkData?.estado !== "pendiente") {
                throw new Error("TOKEN_USADO");
            }
            const tourRef = firebaseAdmin_js_1.adminDb.collection("tours").doc(input.tourId);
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
                const vagoRef = firebaseAdmin_js_1.adminDb.collection("vagos").doc(vagoId);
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
            }
            else {
                if (!input.crearVago) {
                    throw new Error("DATOS_INVALIDOS");
                }
                const dui = input.crearVago.duiNormalizado;
                if (dui) {
                    const duiSnap = await tx.get(firebaseAdmin_js_1.adminDb.collection("vagos").where("duiNormalizado", "==", dui).limit(1));
                    if (!duiSnap.empty) {
                        throw new Error("DUI_EN_USO");
                    }
                }
                const email = input.crearVago.emailNormalizado;
                if (email) {
                    const emailSnap = await tx.get(firebaseAdmin_js_1.adminDb.collection("vagos").where("email", "==", email).limit(1));
                    if (!emailSnap.empty) {
                        throw new Error("EMAIL_EN_USO");
                    }
                }
                const vagoRef = firebaseAdmin_js_1.adminDb.collection("vagos").doc();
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
                montoTotal: (0, registroLinkCore_js_1.montoAcordadoInicial)(tourData?.precioVenta),
                montoPagado: 0,
                estadoPago: "pendiente",
                inscritoEn: firestore_1.FieldValue.serverTimestamp(),
                inscritoPor: "registro_link",
                origen: "link_registro",
            });
            tx.update(linkRef, {
                estado: "usado",
                usadoEn: firestore_1.FieldValue.serverTimestamp(),
                vagoId,
                inscripcionId: inscripcionRef.id,
            });
            return { vagoId, inscripcionId: inscripcionRef.id };
        });
    },
};
function fusionarVagos(...grupos) {
    const unicos = new Map();
    for (const grupo of grupos) {
        for (const item of grupo) {
            unicos.set(item.id, item);
        }
    }
    return Array.from(unicos.values());
}
function documentoVago(datos) {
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
        creadoEn: firestore_1.FieldValue.serverTimestamp(),
    };
}
//# sourceMappingURL=firestoreRegistroRepositorio.js.map