"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.assertAuthenticated = assertAuthenticated;
exports.loadUserRole = loadUserRole;
exports.assertPermission = assertPermission;
exports.assertCallablePermission = assertCallablePermission;
const https_1 = require("firebase-functions/v2/https");
const firebaseAdmin_1 = require("./firebaseAdmin");
const defaultRoles_1 = require("./defaultRoles");
function assertAuthenticated(request) {
    if (!request.auth?.uid) {
        throw new https_1.HttpsError("unauthenticated", "Debes iniciar sesión para ejecutar esta acción.");
    }
    return request.auth.uid;
}
function mapRoleDocument(id, data) {
    return {
        id,
        nombre: String(data.nombre ?? id),
        descripcion: String(data.descripcion ?? ""),
        esSistema: Boolean(data.esSistema),
        restringeToursAsignados: Boolean(data.restringeToursAsignados),
        verFinanzas: Boolean(data.verFinanzas),
        activo: data.activo !== false,
        permisos: (data.permisos ?? (0, defaultRoles_1.getDefaultRoleRecord)(id)?.permisos ?? {}),
    };
}
async function loadUserRole(uid) {
    const userSnap = await firebaseAdmin_1.adminDb.collection("usuarios_sistema").doc(uid).get();
    if (!userSnap.exists) {
        throw new https_1.HttpsError("permission-denied", "No tienes un perfil de sistema activo.");
    }
    const userData = userSnap.data() ?? {};
    if (userData.activo !== true) {
        throw new https_1.HttpsError("permission-denied", "Tu usuario está desactivado.");
    }
    const roleId = typeof userData.rol === "string" ? userData.rol : "";
    if (!roleId) {
        throw new https_1.HttpsError("permission-denied", "Tu usuario no tiene un rol asignado.");
    }
    const roleSnap = await firebaseAdmin_1.adminDb.collection("roles").doc(roleId).get();
    if (roleSnap.exists) {
        return { roleId, role: mapRoleDocument(roleId, (roleSnap.data() ?? {})) };
    }
    const fallback = (0, defaultRoles_1.getDefaultRoleRecord)(roleId);
    if (!fallback) {
        throw new https_1.HttpsError("failed-precondition", "El catálogo de roles no está inicializado. Ejecutá seedDefaultRoles como administrador.");
    }
    return { roleId, role: fallback };
}
async function assertPermission(uid, resource, action) {
    const loaded = await loadUserRole(uid);
    if (!(0, defaultRoles_1.roleHasPermission)(loaded.role, resource, action)) {
        throw new https_1.HttpsError("permission-denied", "No tienes permisos para realizar esta acción.");
    }
    return loaded;
}
async function assertCallablePermission(request, resource, action) {
    const uid = assertAuthenticated(request);
    const loaded = await assertPermission(uid, resource, action);
    return { uid, ...loaded };
}
//# sourceMappingURL=authorization.js.map