"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.DEFAULT_ROLE_RECORDS = void 0;
exports.getDefaultRoleRecord = getDefaultRoleRecord;
exports.roleHasPermission = roleHasPermission;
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
const none = {};
const viewOnly = { view: true };
const viewManage = { view: true, create: true, update: true, delete: true };
const full = { view: true, create: true, update: true, delete: true };
function buildMap(overrides) {
    const map = {};
    for (const resource of RESOURCES) {
        map[resource] = overrides[resource] ?? none;
    }
    return map;
}
exports.DEFAULT_ROLE_RECORDS = [
    {
        id: "admin",
        nombre: "Administrador",
        descripcion: "Acceso completo a la plataforma, usuarios y roles.",
        esSistema: true,
        restringeToursAsignados: false,
        verFinanzas: true,
        activo: true,
        permisos: buildMap(Object.fromEntries(RESOURCES.map((r) => [r, full]))),
    },
    {
        id: "guia",
        nombre: "Guía",
        descripcion: "Opera tours asignados, vagos y transporte sin finanzas globales.",
        esSistema: true,
        restringeToursAsignados: true,
        verFinanzas: false,
        activo: true,
        permisos: buildMap({
            dashboard: viewOnly,
            vagos: viewManage,
            transporte: viewManage,
            tours: viewOnly,
            calendario: viewOnly,
        }),
    },
    {
        id: "operador",
        nombre: "Operador",
        descripcion: "Consulta tours y calendario en modo lectura.",
        esSistema: true,
        restringeToursAsignados: false,
        verFinanzas: false,
        activo: true,
        permisos: buildMap({
            tours: viewOnly,
            calendario: viewOnly,
        }),
    },
];
function getDefaultRoleRecord(roleId) {
    return exports.DEFAULT_ROLE_RECORDS.find((role) => role.id === roleId) ?? null;
}
function roleHasPermission(role, resource, action) {
    if (!role.activo) {
        return false;
    }
    if (action !== "view" && role.permisos[resource]?.view !== true) {
        return false;
    }
    return role.permisos[resource]?.[action] === true;
}
//# sourceMappingURL=defaultRoles.js.map