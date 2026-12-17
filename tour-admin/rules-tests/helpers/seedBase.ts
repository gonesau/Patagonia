import type { RulesTestContext, RulesTestEnvironment } from "@firebase/rules-unit-testing";
import { SEEDED_ROLES } from "./roleFixtures";

type DocumentData = Record<string, unknown>;

interface SeedDocument {
  path: string;
  data: DocumentData;
}

interface SeedUser {
  uid: string;
  rol: string;
  activo?: boolean;
  guiaId?: string;
}

const SEED_USERS: SeedUser[] = [
  { uid: "admin1", rol: "admin" },
  { uid: "operador1", rol: "operador" },
  { uid: "guia1", rol: "guia", guiaId: "g1" },
  { uid: "guia2", rol: "guia", guiaId: "g2" },
  { uid: "contador1", rol: "contador" },
  { uid: "inactivo1", rol: "admin", activo: false },
  { uid: "rolDesactivado1", rol: "desactivado" },
  { uid: "sinRol1", rol: "guia", guiaId: "g1" },
  { uid: "editor1", rol: "editorTours" },
  { uid: "userManager1", rol: "gestorUsuarios" },
  { uid: "userRoleManager1", rol: "gestorUsuariosRoles" },
  { uid: "updater1", rol: "soloActualizar" },
  { uid: "backup1", rol: "respaldos" },
  { uid: "backupViewer1", rol: "lectorRespaldos" },
  { uid: "guiaLegado1", rol: "guiaConEscritura", guiaId: "g1" },
  { uid: "guiaTransporte1", rol: "guiaConTransporte", guiaId: "g1" },
  { uid: "lectorAdmin1", rol: "lectorAdministracion" },
  { uid: "guiaFinanzas1", rol: "guiaConFinanzas", guiaId: "g1" },
  { uid: "guiaTours1", rol: "guiaConTours", guiaId: "g1" },
  { uid: "lectorTransporte1", rol: "lectorTransporte" },
];

export const SEED_STORAGE_PATHS = {
  receipt: "comprobantes/tour2/recibo.pdf",
  guideDocument: "guias/g1/documentos/identificacion.pdf",
  backup: "backups/b1/respaldo.json",
  configFile: "configuracion/logo.png",
} as const;

function buildRoleDocuments(): SeedDocument[] {
  return SEEDED_ROLES.map(({ id, ...role }) => ({ path: `roles/${id}`, data: { ...role } }));
}

function buildUserDocuments(): SeedDocument[] {
  return SEED_USERS.map((user) => ({
    path: `usuarios_sistema/${user.uid}`,
    data: {
      email: `${user.uid}@test.com`,
      nombre: user.uid,
      rol: user.rol,
      activo: user.activo ?? true,
      ...(user.guiaId ? { guiaId: user.guiaId } : {}),
    },
  }));
}

function buildTourDocuments(tourId: string, guiaId: string): SeedDocument[] {
  const inscriptionId = `insc-${tourId}`;
  return [
    { path: `tours/${tourId}`, data: { nombre: `Tour ${tourId}`, guiaId, estado: "programado" } },
    {
      path: `tours/${tourId}/inscripciones/${inscriptionId}`,
      data: {
        vagoId: "vago1",
        vagoNombre: "Vago Uno",
        estado: "confirmado",
        montoTotal: 1000,
        montoPagado: 400,
        estadoPago: "parcial",
      },
    },
    {
      path: `pagos/pago-${tourId}`,
      data: { tourId, inscripcionId: inscriptionId, monto: 400, metodo: "efectivo" },
    },
    {
      path: `devoluciones/dev-${tourId}`,
      data: { tourId, inscripcionId: inscriptionId, monto: 50, motivo: "ajuste" },
    },
    {
      path: `notificaciones/notif-${tourId}`,
      data: { tourId, tipo: "recordatorio", mensaje: "Recordatorio de salida" },
    },
  ];
}

function buildGuideDocuments(guiaId: string): SeedDocument[] {
  return [
    { path: `guias/${guiaId}`, data: { nombre: `Guia ${guiaId}`, activo: true } },
    { path: `guias/${guiaId}/documentos/doc1`, data: { tipo: "identificacion" } },
  ];
}

function buildCatalogDocuments(): SeedDocument[] {
  return [
    {
      path: "vagos/vago1",
      data: { nombre: "Vago Uno", email: "vago1@test.com", activo: true, guiaIdsConAcceso: ["g1"] },
    },
    {
      path: "vagos/vago2",
      data: { nombre: "Vago Dos", email: "vago2@test.com", activo: true, guiaIdsConAcceso: ["g2"] },
    },
    { path: "vagos/vago3", data: { nombre: "Vago Tres", email: "vago3@test.com", activo: true } },
    { path: "transporte/transp1", data: { nombre: "Van 1", capacidad: 12 } },
    { path: "categoriasCompra/cat1", data: { nombre: "Alimentos" } },
    { path: "tiposVehiculo/tv1", data: { nombre: "Van" } },
    { path: "relacionesEmergencia/rel1", data: { nombre: "Madre" } },
    { path: "metodosPago/mp1", data: { nombre: "Efectivo" } },
    { path: "estadosGuia/eg1", data: { nombre: "Disponible" } },
    { path: "nivelesExperiencia/ne1", data: { nombre: "Principiante" } },
    { path: "cuentasBancarias/cb1", data: { banco: "Banco Uno", activo: true } },
    { path: "terrenos/ter1", data: { nombre: "Bosque", factor: 1.2 } },
    { path: "configuracion/general", data: { empresa: "Patagonia" } },
    { path: "configuracion_pagos/general", data: { instrucciones: "Transferir" } },
    { path: "backups/b1", data: { creadoPor: "admin1" } },
  ];
}

function buildAllDocuments(): SeedDocument[] {
  return [
    ...buildRoleDocuments(),
    ...buildUserDocuments(),
    ...buildTourDocuments("tour1", "g1"),
    ...buildTourDocuments("tour2", "g2"),
    ...buildGuideDocuments("g1"),
    ...buildGuideDocuments("g2"),
    ...buildCatalogDocuments(),
  ];
}

async function writeDocuments(context: RulesTestContext, documents: SeedDocument[]): Promise<void> {
  const db = context.firestore();
  await Promise.all(documents.map((document) => db.doc(document.path).set(document.data)));
}

async function writeStorageFiles(context: RulesTestContext): Promise<void> {
  const storage = context.storage();
  const content = new Uint8Array([1, 2, 3, 4]);
  const metadata = { contentType: "application/octet-stream" };
  await Promise.all(
    Object.values(SEED_STORAGE_PATHS).map(async (path) => {
      await storage.ref(path).put(content, metadata);
    }),
  );
}

export async function seedBase(env: RulesTestEnvironment): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    await writeDocuments(context, buildAllDocuments());
    await writeStorageFiles(context);
  });
}

/**
 * Removes role documents to reproduce the legacy state where
 * usuarios_sistema.rol points to a role that was never seeded.
 */
export async function deleteRoleDocuments(env: RulesTestEnvironment, roleIds: string[]): Promise<void> {
  await env.withSecurityRulesDisabled(async (context) => {
    const db = context.firestore();
    await Promise.all(roleIds.map((roleId) => db.doc(`roles/${roleId}`).delete()));
  });
}
