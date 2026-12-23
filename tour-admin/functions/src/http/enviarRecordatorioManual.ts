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

const MAX_CUSTOM_MESSAGE_LENGTH = 2000;

export const enviarRecordatorioManual = onCall(async (request) => {
  const payload = readPayload(request.data);
  const tourId = readRequiredTourId(payload);
  const inscripcionIds = readOptionalInscripcionIds(payload);
  const customMessage = readOptionalText(payload, "mensajePersonalizado", MAX_CUSTOM_MESSAGE_LENGTH);
  if (!customMessage) {
    throw new HttpsError("invalid-argument", "tourId y mensajePersonalizado son obligatorios.");
  }
  const { uid } = await assertActiveUserWithPermission(request, "tours", "update", { tourId });

  const tourSnapshot = await adminDb.collection("tours").doc(tourId).get();
  const tour = tourSnapshot.data();
  if (!tour) {
    throw new HttpsError("not-found", "No se encontró la ocurrencia.");
  }
  const inscripcionesCol = adminDb.collection("tours").doc(tourId).collection("inscripciones");
  const inscripcionesData =
    inscripcionIds.length > 0
      ? (await Promise.all(inscripcionIds.map((id) => inscripcionesCol.doc(id).get())))
          .filter((snap) => snap.exists && snap.data()?.estado !== "cancelado")
          .map((snap) => snap.data()!)
      : (await inscripcionesCol.where("estado", "!=", "cancelado").get()).docs.map((item) => item.data());

  const destinatarios = emailsDeInscripciones(inscripcionesData);
  const tourNombre = String(tour.nombre ?? "Tour");
  const htmlBody = `<p>${sanitizeHtmlText(customMessage)}</p>`;
  const enviados: string[] = [];
  for (const email of destinatarios) {
    try {
      await sendEmail({
        to: email,
        subject: `Recordatorio manual - ${tourNombre}`,
        htmlBody,
      });
      enviados.push(email);
    } catch (error) {
      logger.warn("enviarRecordatorioManual: fallo envío a destinatario", { uid, tourId, email, error });
    }
  }
  await adminDb.collection("notificaciones").add({
    tourId,
    tipo: "manual",
    destinatarios: enviados,
    omitidosSinEmail: inscripcionesData.length - destinatarios.length,
    estado: "enviada",
    enviadaEn: new Date(),
  });

  logger.info("enviarRecordatorioManual ok", { uid, tourId, recipientCount: enviados.length });
  return { ok: true };
});
