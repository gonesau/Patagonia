import { logger } from "firebase-functions";
import { onCall, HttpsError } from "firebase-functions/v2/https";
import { resolveShareableFolderUrl } from "../drive/resolveShareableFolderUrl";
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

function buildDriveLinkHtml(folderUrl: string): string {
  try {
    return new URL(folderUrl).protocol === "https:" ? `<p>Fotos: ${sanitizeHtmlText(folderUrl)}</p>` : "";
  } catch {
    return "";
  }
}

export const enviarLinkFotos = onCall(async (request) => {
  const payload = readPayload(request.data);
  const tourId = readRequiredTourId(payload);
  const inscripcionIds = readOptionalInscripcionIds(payload);
  const customMessage = readOptionalText(payload, "mensajePersonalizado", MAX_CUSTOM_MESSAGE_LENGTH);
  const { uid } = await assertActiveUserWithPermission(request, "tours", "update", { tourId });

  const tourSnapshot = await adminDb.collection("tours").doc(tourId).get();
  const tour = tourSnapshot.data();
  if (!tour) {
    throw new HttpsError("failed-precondition", "La ocurrencia no tiene carpeta de Drive registrada.");
  }
  const driveFolderUrl = resolveShareableFolderUrl(tour);
  const inscripcionesCol = adminDb.collection("tours").doc(tourId).collection("inscripciones");
  const inscripcionesData =
    inscripcionIds.length > 0
      ? (await Promise.all(inscripcionIds.map((id) => inscripcionesCol.doc(id).get())))
          .filter((snap) => snap.exists && snap.data()?.estado !== "cancelado")
          .map((snap) => snap.data()!)
      : (await inscripcionesCol.where("estado", "!=", "cancelado").get()).docs.map((item) => item.data());

  const plantillas = await getPlantillasEmailConfig();
  const htmlExtra = plantillas.linkFotosCuerpoHtml ?? "";

  const destinatarios = emailsDeInscripciones(inscripcionesData);
  const driveLinkHtml = buildDriveLinkHtml(driveFolderUrl);
  const tourNombre = String(tour.nombre ?? "Tour");

  const htmlBody = [
    `<p>${sanitizeHtmlText(customMessage || DEFAULT_MESSAGE)}</p>`,
    htmlExtra,
    driveLinkHtml,
  ]
    .filter(Boolean)
    .join("");
  const enviados: string[] = [];
  for (const email of destinatarios) {
    try {
      await sendEmail({
        to: email,
        subject: `Fotos del tour ${tourNombre}`,
        htmlBody,
      });
      enviados.push(email);
    } catch (error) {
      logger.warn("enviarLinkFotos: fallo envío a destinatario", { uid, tourId, email, error });
    }
  }
  await adminDb.collection("notificaciones").add({
    tourId,
    tipo: "link_fotos",
    destinatarios: enviados,
    omitidosSinEmail: inscripcionesData.length - destinatarios.length,
    estado: "enviada",
    enviadaEn: new Date(),
  });

  logger.info("enviarLinkFotos ok", { uid, tourId, recipientCount: enviados.length });
  return { ok: true };
});
