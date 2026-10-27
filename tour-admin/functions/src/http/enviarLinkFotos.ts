import { logger } from "firebase-functions";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { adminDb } from "../shared/firebaseAdmin";
import { sendEmail } from "../shared/emailService";
import { emailsDeInscripciones } from "../shared/emailRecipients";
import { getPlantillasEmailConfig } from "../shared/configEmailTemplates";

export const enviarLinkFotos = onCall(async (request) => {
  if (!request.auth) {
    throw new HttpsError("unauthenticated", "Debes iniciar sesión para ejecutar esta acción.");
  }
  const { tourId, mensajePersonalizado, inscripcionIds } = request.data as {
    tourId?: string;
    mensajePersonalizado?: string;
    inscripcionIds?: string[];
  };
  if (!tourId) {
    throw new HttpsError("invalid-argument", "tourId es obligatorio.");
  }
  const tourSnapshot = await adminDb.collection("tours").doc(tourId).get();
  const tour = tourSnapshot.data();
  if (!tour || !tour.driveFolderUrl) {
    throw new HttpsError("failed-precondition", "La ocurrencia no tiene carpeta de Drive registrada.");
  }
  let query = adminDb
    .collection("tours")
    .doc(tourId)
    .collection("inscripciones")
    .where("estado", "!=", "cancelado");

  if (inscripcionIds && inscripcionIds.length > 0) {
    query = query.where("__name__", "in", inscripcionIds);
  }

  const inscripciones = await query.get();

  const plantillas = await getPlantillasEmailConfig();
  const htmlExtra = plantillas.linkFotosCuerpoHtml ?? "";

  const destinatarios = emailsDeInscripciones(inscripciones.docs.map((item) => item.data()));
  const htmlBody = [
    `<p>${mensajePersonalizado ?? "Gracias por participar."}</p>`,
    htmlExtra,
    `<p>Fotos: ${tour.driveFolderUrl}</p>`,
  ]
    .filter(Boolean)
    .join("");
  for (const email of destinatarios) {
    await sendEmail({
      to: email,
      subject: `Fotos del tour ${tour.nombre}`,
      htmlBody,
    });
  }
  await adminDb.collection("notificaciones").add({
    tourId,
    tipo: "link_fotos",
    destinatarios,
    omitidosSinEmail: inscripciones.size - destinatarios.length,
    estado: "enviada",
    enviadaEn: new Date(),
  });

  logger.info("Solicitud enviarLinkFotos", { userId: request.auth.uid, payload: request.data });
  return { ok: true };
});
