import { logger } from "firebase-functions";
import { onSchedule } from "firebase-functions/v2/scheduler";
import { Timestamp } from "firebase-admin/firestore";
import { adminDb } from "../shared/firebaseAdmin";
import { sendEmail } from "../shared/emailService";
import { emailsDeInscripciones } from "../shared/emailRecipients";
import { getPlantillasEmailConfig } from "../shared/configEmailTemplates";
import { sanitizeHtmlText } from "../shared/htmlEscape";

export const recordatoriosscheduler = onSchedule(
  { schedule: "0 8 * * *", timeZone: "America/El_Salvador" },
  async () => {
    const now = new Date();
    const plantillasConfig = await getPlantillasEmailConfig();
    const checkAndSend = async (daysAhead: number, field: "recordatorio7dEnviado" | "recordatorio1dEnviado") => {
      const start = new Date(now);
      start.setDate(start.getDate() + daysAhead);
      start.setHours(0, 0, 0, 0);
      const end = new Date(start);
      end.setHours(23, 59, 59, 999);
      const toursSnapshot = await adminDb
        .collection("tours")
        .where("fechaInicio", ">=", Timestamp.fromDate(start))
        .where("fechaInicio", "<=", Timestamp.fromDate(end))
        .where(field, "==", false)
        .get();

      for (const tourDoc of toursSnapshot.docs) {
        const tour = tourDoc.data();
        if (tour.cancelado === true || tour.activo === false || tour.eliminadoDefinitivamente === true) {
          continue;
        }
        if (tour.recordatoriosAutomaticosHabilitados === false) {
          continue;
        }
        const inscripciones = await adminDb
          .collection("tours")
          .doc(tourDoc.id)
          .collection("inscripciones")
          .where("estado", "in", ["inscrito", "confirmado"])
          .get();
        const plantillaExtra =
          field === "recordatorio7dEnviado"
            ? plantillasConfig.recordatorio7dCuerpoHtml
            : plantillasConfig.recordatorio1dCuerpoHtml;
        const tourNombre = String(tour.nombre ?? "Tour");
        const puntoEncuentro = String(tour.puntoEncuentro ?? "Por confirmar");
        const baseHtml = `<p>Recordatorio de salida para ${sanitizeHtmlText(tourNombre)}. Punto de encuentro: ${sanitizeHtmlText(puntoEncuentro)}</p>`;
        const htmlBody = [baseHtml, plantillaExtra ?? ""].filter(Boolean).join("");
        const enviados: string[] = [];
        for (const email of emailsDeInscripciones(inscripciones.docs.map((item) => item.data()))) {
          try {
            await sendEmail({
              to: email,
              subject: `Recordatorio de tour - ${tourNombre}`,
              htmlBody,
            });
            enviados.push(email);
          } catch (error) {
            logger.warn("Fallo envío de recordatorio programado", { tourId: tourDoc.id, field, email, error });
          }
        }
        await tourDoc.ref.update({ [field]: true });
        if (enviados.length > 0) {
          await adminDb.collection("notificaciones").add({
            tourId: tourDoc.id,
            tipo: field === "recordatorio7dEnviado" ? "recordatorio_7d" : "recordatorio_1d",
            destinatarios: enviados,
            estado: "enviada",
            enviadaEn: new Date(),
          });
        }
      }
    };

    await checkAndSend(7, "recordatorio7dEnviado");
    await checkAndSend(1, "recordatorio1dEnviado");
    logger.info("Ejecución programada de recordatorios finalizada.");
  },
);
