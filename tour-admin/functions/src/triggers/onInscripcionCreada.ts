import { logger } from "firebase-functions";
import { onDocumentCreated } from "firebase-functions/v2/firestore";
import { adminDb } from "../shared/firebaseAdmin";
import { sendEmail } from "../shared/emailService";
import { getPlantillasEmailConfig } from "../shared/configEmailTemplates";
import { debeOmitirConfirmacionEmail } from "../domain/registroIdentidad";
import { construirOpcionesPago } from "../domain/opcionesPago";
import { construirBloquePagoHtml } from "../domain/opcionesPagoEmail";
import { firestoreRegistroRepositorio } from "../registro/firestoreRegistroRepositorio";
import { sanitizeHtmlText } from "../shared/htmlEscape";

const BLOQUE_PAGO_GENERICO = "<p><strong>Pago:</strong> la administración te contactará para coordinar el pago.</p>";

async function construirBloquePagoSeguro(tour: FirebaseFirestore.DocumentData): Promise<string> {
  try {
    const datos = await firestoreRegistroRepositorio.obtenerDatosPago();
    const opciones = construirOpcionesPago({
      tour: {
        nombre: String(tour.nombre ?? "Tour"),
        precioVenta: Number(tour.precioVenta),
        linkPagoWompi: typeof tour.linkPagoWompi === "string" ? tour.linkPagoWompi : undefined,
      },
      datos,
    });
    return construirBloquePagoHtml(opciones);
  } catch (error) {
    logger.error("No se pudieron cargar las opciones de pago para el correo", { error });
    return BLOQUE_PAGO_GENERICO;
  }
}

export const onInscripcionCreada = onDocumentCreated(
  "tours/{tourId}/inscripciones/{inscripcionId}",
  async (event) => {
    const data = event.data?.data();
    if (!data) {
      return;
    }
    const tourSnapshot = await adminDb.collection("tours").doc(event.params.tourId).get();
    const tour = tourSnapshot.data();
    if (!tour) {
      return;
    }

    const plantillaId = typeof tour.plantillaId === "string" ? tour.plantillaId : "";
    const plantillaSnap = plantillaId ? await adminDb.collection("tour_plantillas").doc(plantillaId).get() : null;
    const plantilla = plantillaSnap?.exists ? plantillaSnap.data() : undefined;

    const guiaId = typeof tour.guiaId === "string" ? tour.guiaId : "";
    const guiaSnap = guiaId ? await adminDb.collection("guias").doc(guiaId).get() : null;
    const guia = guiaSnap?.exists ? guiaSnap.data() : undefined;
    const guiaNombre =
      guia && typeof guia.nombre === "string" && typeof guia.apellido === "string"
        ? `${guia.nombre} ${guia.apellido}`.trim()
        : "Por confirmar";

    const queLlevar =
      (typeof tour.queLlevar === "string" && tour.queLlevar) ||
      (plantilla && typeof plantilla.queLlevar === "string" && plantilla.queLlevar) ||
      "";
    const descripcionTour =
      (typeof tour.descripcion === "string" && tour.descripcion) ||
      (plantilla && typeof plantilla.descripcion === "string" && plantilla.descripcion) ||
      "";
    const montoTotal =
      typeof data.montoTotal === "number" ? data.montoTotal : Number(data.montoTotal ?? 0);
    const correo = typeof data.vagoEmail === "string" ? data.vagoEmail.trim() : "";
    const aviso = debeOmitirConfirmacionEmail(correo, montoTotal);
    if (aviso.omitir) {
      logger.info("onInscripcionCreada sin email, se omite el envío", {
        tourId: event.params.tourId,
        inscripcionId: event.params.inscripcionId,
      });
      return;
    }
    const plantillas = await getPlantillasEmailConfig();
    const tourNombre = typeof tour.nombre === "string" && tour.nombre.trim() ? tour.nombre : "Tour";
    const puntoEncuentro =
      typeof tour.puntoEncuentro === "string" && tour.puntoEncuentro.trim() ? tour.puntoEncuentro : "Por confirmar";
    const vagoNombreSafe = sanitizeHtmlText(typeof data.vagoNombre === "string" ? data.vagoNombre : "");
    const tourNombreSafe = sanitizeHtmlText(tourNombre);
    const puntoEncuentroSafe = sanitizeHtmlText(puntoEncuentro);
    const guiaNombreSafe = sanitizeHtmlText(guiaNombre);
    const queLlevarSafe = queLlevar ? sanitizeHtmlText(queLlevar) : "";
    const startDate = tour.fechaInicio.toDate();
    const endDate = typeof tour.fechaFin?.toDate === "function" ? tour.fechaFin.toDate() : startDate;

    const notifRef = adminDb
      .collection("notificaciones")
      .doc(`confirmacion_${event.params.tourId}_${event.params.inscripcionId}`);
    const claimed = await adminDb.runTransaction(async (tx) => {
      const existing = await tx.get(notifRef);
      if (existing.exists) {
        return false;
      }
      tx.set(notifRef, {
        tourId: event.params.tourId,
        tipo: "confirmacion",
        destinatarios: [correo],
        estado: "enviando",
        enviadaEn: new Date(),
      });
      return true;
    });
    if (!claimed) {
      logger.info("onInscripcionCreada ya procesado; se omite envío duplicado", {
        tourId: event.params.tourId,
        inscripcionId: event.params.inscripcionId,
      });
      return;
    }

    const htmlParts = [
      `<p>Hola ${vagoNombreSafe}, tu inscripción está registrada para <strong>${tourNombreSafe}</strong>.</p>`,
      `<p><strong>Fecha y hora:</strong> ${startDate.toLocaleString("es-SV")}</p>`,
      `<p><strong>Punto de encuentro:</strong> ${puntoEncuentroSafe}</p>`,
      `<p><strong>Guía:</strong> ${guiaNombreSafe}</p>`,
      queLlevarSafe ? `<p><strong>Qué llevar:</strong> ${queLlevarSafe}</p>` : "",
      aviso.incluirMonto
        ? `<p><strong>Monto total acordado:</strong> $${montoTotal.toFixed(2)} USD</p>`
        : `<p>El monto se confirmará con administración.</p>`,
      await construirBloquePagoSeguro(tour),
      plantillas.confirmacionCuerpoHtml ?? "",
    ].filter(Boolean);

    const calendarDescription = [descripcionTour, queLlevar ? `Qué llevar: ${queLlevar}` : ""]
      .filter(Boolean)
      .join("\n\n");

    try {
      await sendEmail({
        to: correo,
        subject: `Confirmación de inscripción - ${tourNombre}`,
        htmlBody: htmlParts.join(""),
        calendar: {
          title: tourNombre,
          description: calendarDescription || "Tour Patagonia",
          location: puntoEncuentro,
          start: startDate,
          end: endDate,
        },
      });
      await notifRef.update({ estado: "enviada", enviadaEn: new Date() });
    } catch (error) {
      await notifRef.delete().catch(() => undefined);
      throw error;
    }

    logger.info("Trigger onInscripcionCreada ejecutado", {
      tourId: event.params.tourId,
      inscripcionId: event.params.inscripcionId,
    });
  },
);
