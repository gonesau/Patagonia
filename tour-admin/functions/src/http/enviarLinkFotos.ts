import { logger } from "firebase-functions";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { assertActiveUserWithPermission } from "../shared/authorization";
import {
  readOptionalInscripcionIds,
  readOptionalText,
  readPayload,
  readRequiredTourId,
} from "../shared/callableInput";
import { adminDb } from "../shared/firebaseAdmin";
import { sanitizeHtmlText } from "../shared/htmlEscape";
import { sendEmail } from "../shared/emailService";
import { emailsDeInscripciones } from "../shared/emailRecipients";
import { getPlantillasEmailConfig } from "../shared/configEmailTemplates";

const MAX_CUSTOM_MESSAGE_LENGTH = 2000;
const DEFAULT_MESSAGE = "Gracias por participar.";

export const enviarLinkFotos = onCall(async (request) => {
  const payload = readPayload(request.data);
  const tourId = readRequiredTourId(payload);
  const inscripcionIds = readOptionalInscripcionIds(payload);
  const customMessage = readOptionalText(payload, "mensajePersonalizado", MAX_CUSTOM_MESSAGE_LENGTH);
  const { uid } = await assertActiveUserWithPermission(request, "tours", "update", { tourId });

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

  if (inscripcionIds.length > 0) {
    query = query.where("__name__", "in", inscripcionIds);
  }

  const inscripciones = await query.get();

  const plantillas = await getPlantillasEmailConfig();
  const htmlExtra = plantillas.linkFotosCuerpoHtml ?? "";

  const destinatarios = emailsDeInscripciones(inscripciones.docs.map((item) => item.data()));
  
  const driveFolderUrl = typeof tour.driveFolderUrl === "string" ? tour.driveFolderUrl : "";
  const driveLinkHtml = driveFolderUrl 
    ? (() => {
        try {
          const parsed = new URL(driveFolderUrl);
          if (parsed.protocol === "https:") {
            return `<p>Fotos: ${sanitizeHtmlText(driveFolderUrl)}</p>`;
          }
        } catch {
          // Invalid URL, skip it
        }
        return "";
      })()
    : "";
  
  const htmlBody = [
    `<p>${sanitizeHtmlText(customMessage || DEFAULT_MESSAGE)}</p>`,
    htmlExtra,
    driveLinkHtml,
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

  logger.info("enviarLinkFotos ok", { uid, tourId, recipientCount: destinatarios.length });
  return { ok: true };
});
