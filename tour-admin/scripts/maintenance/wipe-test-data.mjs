import { createRequire } from "node:module";

const require = createRequire(import.meta.url);
const admin = require("../../functions/node_modules/firebase-admin");

const EXPECTED_PROJECT_ID = "patagonia-12448";
const BATCH_SIZE = 400;
const STORAGE_PREFIXES = ["comprobantes/"];
const ROOT_COLLECTIONS = ["vagos", "compras", "pagos", "devoluciones", "notificaciones", "registro_links"];

function readFlagValue(args, flag) {
  const index = args.indexOf(flag);
  return index >= 0 ? args[index + 1] : undefined;
}

function parseOptions(args) {
  return {
    confirmProjectId: readFlagValue(args, "--confirm"),
    storageBucket: readFlagValue(args, "--bucket") ?? process.env.STORAGE_BUCKET,
    includeAuditoria: args.includes("--incluir-auditoria"),
  };
}

function initFirebase(storageBucket) {
  if (admin.apps.length === 0) {
    admin.initializeApp({ projectId: EXPECTED_PROJECT_ID, storageBucket });
  }
  return { db: admin.firestore(), storage: admin.storage() };
}

async function countCollection(db, collectionName) {
  const snapshot = await db.collection(collectionName).count().get();
  return snapshot.data().count;
}

async function countSubcollectionGroup(db, groupName) {
  const snapshot = await db.collectionGroup(groupName).count().get();
  return snapshot.data().count;
}

async function deleteCollectionInBatches(db, collectionName) {
  let deleted = 0;
  for (;;) {
    const snapshot = await db.collection(collectionName).limit(BATCH_SIZE).get();
    if (snapshot.empty) {
      return deleted;
    }
    const batch = db.batch();
    snapshot.docs.forEach((docSnap) => batch.delete(docSnap.ref));
    await batch.commit();
    deleted += snapshot.size;
  }
}

async function deleteToursRecursively(db) {
  const snapshot = await db.collection("tours").get();
  for (const tourDoc of snapshot.docs) {
    await db.recursiveDelete(tourDoc.ref);
  }
  return snapshot.size;
}

async function listStorageFiles(storage, prefix) {
  const [files] = await storage.bucket().getFiles({ prefix });
  return files.length;
}

async function buildReport(db, storage, options) {
  const report = {
    tours: await countCollection(db, "tours"),
    "tours/*/inscripciones": await countSubcollectionGroup(db, "inscripciones"),
  };
  for (const name of ROOT_COLLECTIONS) {
    report[name] = await countCollection(db, name);
  }
  if (options.includeAuditoria) {
    report.auditoria = await countCollection(db, "auditoria");
  }
  if (options.storageBucket) {
    for (const prefix of STORAGE_PREFIXES) {
      report[`storage:${prefix}`] = await listStorageFiles(storage, prefix);
    }
  }
  return report;
}

async function wipe(db, storage, options) {
  console.log(`[wipe] tours (con subcolecciones): ${await deleteToursRecursively(db)} eliminados`);
  for (const name of ROOT_COLLECTIONS) {
    console.log(`[wipe] ${name}: ${await deleteCollectionInBatches(db, name)} eliminados`);
  }
  if (options.includeAuditoria) {
    console.log(`[wipe] auditoria: ${await deleteCollectionInBatches(db, "auditoria")} eliminados`);
  }
  if (!options.storageBucket) {
    console.warn("[wipe] Storage omitido: indica --bucket <nombre> o STORAGE_BUCKET para borrar comprobantes.");
    return;
  }
  for (const prefix of STORAGE_PREFIXES) {
    await storage.bucket().deleteFiles({ prefix });
    console.log(`[wipe] storage ${prefix}: eliminado`);
  }
}

async function run() {
  const options = parseOptions(process.argv.slice(2));
  const isConfirmed = options.confirmProjectId === EXPECTED_PROJECT_ID;
  const { db, storage } = initFirebase(options.storageBucket);

  console.log(`[wipe] Proyecto: ${EXPECTED_PROJECT_ID}`);
  console.log("[wipe] Registros encontrados:");
  console.table(await buildReport(db, storage, options));

  if (!isConfirmed) {
    console.log(
      `[wipe] Modo simulación: no se borró nada. Para borrar ejecuta con --confirm ${EXPECTED_PROJECT_ID} ` +
        "después de crear un backup desde Administración.",
    );
    return;
  }

  await wipe(db, storage, options);
  console.log("[wipe] Limpieza completada.");
}

run().catch((error) => {
  console.error("[wipe] Error durante la limpieza:", error);
  process.exitCode = 1;
});
