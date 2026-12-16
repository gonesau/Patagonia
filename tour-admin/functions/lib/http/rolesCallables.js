"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.seedDefaultRoles = exports.deleteRole = exports.saveRole = void 0;
const firebase_functions_1 = require("firebase-functions");
const https_1 = require("firebase-functions/v2/https");
const firestore_1 = require("firebase-admin/firestore");
const authorization_1 = require("../shared/authorization");
const defaultRoles_1 = require("../shared/defaultRoles");
const firebaseAdmin_1 = require("../shared/firebaseAdmin");
const RESOURCES = [
    "dashboard",
    "vagos",
    "guias",
    "transporte",
    "tours",
    "calendario",
    "plantillas",
    "compras",
    "reportes",
    "administracion",
    "configuracion",
    "backup",
    "usuarios",
    "roles",
];
const ACTIONS = ["view", "create", "update", "delete"];
const ROLE_ID_PATTERN = /^[a-z][a-z0-9_-]{1,62}$/;
function normalizePermisos(input) {
    const result = {};
    for (const resource of RESOURCES) {
        const source = input?.[resource] ?? {};
        result[resource] = {
            view: source.view === true,
            create: source.create === true,
            update: source.update === true,
            delete: source.delete === true,
        };
        const entry = result[resource];
        const hasMutation = entry.create === true || entry.update === true || entry.delete === true;
        if (hasMutation && entry.view !== true) {
            throw new https_1.HttpsError("invalid-argument", `El recurso "${resource}" requiere view si tiene create/update/delete.`);
        }
    }
    return result;
}
function ensureAdminLockoutProtection(roleId, esSistema, permisos) {
    if (!(esSistema && roleId === "admin")) {
        return;
    }
    for (const action of ACTIONS) {
        if (permisos.roles[action] !== true) {
            throw new https_1.HttpsError("failed-precondition", 'El rol admin no puede perder acceso completo a "roles".');
        }
    }
    if (permisos.usuarios.view !== true) {
        throw new https_1.HttpsError("failed-precondition", 'El rol admin debe conservar view sobre "usuarios".');
    }
}
async function writeAudit(input) {
    await firebaseAdmin_1.adminDb.collection("auditoria").add({
        ...input,
        creadoEn: firestore_1.FieldValue.serverTimestamp(),
    });
}
exports.saveRole = (0, https_1.onCall)(async (request) => {
    const { uid } = await (0, authorization_1.assertCallablePermission)(request, "roles", "update");
    const payload = request.data;
    const nombre = typeof payload.nombre === "string" ? payload.nombre.trim() : "";
    const descripcion = typeof payload.descripcion === "string" ? payload.descripcion.trim() : "";
    if (nombre.length < 2) {
        throw new https_1.HttpsError("invalid-argument", "El nombre del rol es obligatorio.");
    }
    const existingId = typeof payload.id === "string" ? payload.id.trim() : "";
    const roleId = existingId ||
        nombre
            .normalize("NFD")
            .replace(/[\u0300-\u036f]/g, "")
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, "-")
            .replace(/^-+|-+$/g, "")
            .slice(0, 63);
    if (!ROLE_ID_PATTERN.test(roleId)) {
        throw new https_1.HttpsError("invalid-argument", "Id de rol inválido.");
    }
    const existingSnap = await firebaseAdmin_1.adminDb.collection("roles").doc(roleId).get();
    const existing = existingSnap.data();
    const esSistema = Boolean(existing?.esSistema);
    if (existingSnap.exists && esSistema && existingId !== roleId) {
        throw new https_1.HttpsError("failed-precondition", "No se puede renombrar el id de un rol de sistema.");
    }
    const permisos = normalizePermisos(payload.permisos);
    ensureAdminLockoutProtection(roleId, esSistema || roleId === "admin", permisos);
    const isCreate = !existingSnap.exists;
    if (isCreate) {
        await (0, authorization_1.assertCallablePermission)(request, "roles", "create");
    }
    const doc = {
        nombre,
        descripcion,
        esSistema: esSistema || roleId === "admin" || roleId === "guia" || roleId === "operador",
        restringeToursAsignados: Boolean(payload.restringeToursAsignados),
        verFinanzas: Boolean(payload.verFinanzas),
        permisos,
        activo: payload.activo !== false,
        actualizadoEn: firestore_1.FieldValue.serverTimestamp(),
        ...(isCreate ? { creadoEn: firestore_1.FieldValue.serverTimestamp() } : {}),
    };
    await firebaseAdmin_1.adminDb.collection("roles").doc(roleId).set(doc, { merge: true });
    await writeAudit({
        usuarioId: uid,
        accion: isCreate ? "role.create" : "role.update",
        entidad: "roles",
        entidadId: roleId,
        detalle: { nombre, verFinanzas: doc.verFinanzas },
    });
    firebase_functions_1.logger.info("saveRole ok", { roleId, isCreate, uid });
    return { id: roleId };
});
exports.deleteRole = (0, https_1.onCall)(async (request) => {
    const { uid } = await (0, authorization_1.assertCallablePermission)(request, "roles", "delete");
    const roleId = typeof request.data?.id === "string" ? request.data.id.trim() : "";
    if (!roleId) {
        throw new https_1.HttpsError("invalid-argument", "id es obligatorio.");
    }
    const roleSnap = await firebaseAdmin_1.adminDb.collection("roles").doc(roleId).get();
    if (!roleSnap.exists) {
        throw new https_1.HttpsError("not-found", "El rol no existe.");
    }
    if (roleSnap.data()?.esSistema) {
        throw new https_1.HttpsError("failed-precondition", "No se pueden eliminar roles de sistema.");
    }
    const assigned = await firebaseAdmin_1.adminDb.collection("usuarios_sistema").where("rol", "==", roleId).limit(1).get();
    if (!assigned.empty) {
        throw new https_1.HttpsError("failed-precondition", "El rol tiene usuarios asignados. Reasignalos antes de eliminar.");
    }
    await firebaseAdmin_1.adminDb.collection("roles").doc(roleId).delete();
    await writeAudit({
        usuarioId: uid,
        accion: "role.delete",
        entidad: "roles",
        entidadId: roleId,
        detalle: {},
    });
    return { id: roleId, deleted: true };
});
exports.seedDefaultRoles = (0, https_1.onCall)(async (request) => {
    const { uid } = await (0, authorization_1.assertCallablePermission)(request, "roles", "create");
    let created = 0;
    let updated = 0;
    for (const role of defaultRoles_1.DEFAULT_ROLE_RECORDS) {
        const ref = firebaseAdmin_1.adminDb.collection("roles").doc(role.id);
        const snap = await ref.get();
        if (snap.exists) {
            await ref.set({
                ...role,
                actualizadoEn: firestore_1.FieldValue.serverTimestamp(),
            }, { merge: true });
            updated += 1;
        }
        else {
            await ref.set({
                ...role,
                creadoEn: firestore_1.FieldValue.serverTimestamp(),
                actualizadoEn: firestore_1.FieldValue.serverTimestamp(),
            });
            created += 1;
        }
    }
    await writeAudit({
        usuarioId: uid,
        accion: "role.seed",
        entidad: "roles",
        entidadId: "defaults",
        detalle: { created, updated },
    });
    firebase_functions_1.logger.info("seedDefaultRoles ok", { created, updated, uid });
    return { created, updated };
});
//# sourceMappingURL=rolesCallables.js.map