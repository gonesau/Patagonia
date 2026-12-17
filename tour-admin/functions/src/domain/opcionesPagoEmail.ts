import type { OpcionesPago } from "./opcionesPago";
import { sanitizeHtmlText } from "../shared/htmlEscape";

function validateHttpsUrl(url: string): boolean {
  if (!url || typeof url !== "string") {
    return false;
  }
  try {
    const parsed = new URL(url);
    return parsed.protocol === "https:";
  } catch {
    return false;
  }
}

export function escaparHtml(valor: string): string {
  return sanitizeHtmlText(valor);
}

function bloqueTarjeta(link: string): string {
  if (!validateHttpsUrl(link)) {
    return "";
  }
  const escapedLink = sanitizeHtmlText(link);
  return `<p><strong>Tarjeta de débito o crédito:</strong> <a href="${escapedLink}">Pagar en línea con Wompi</a></p>`;
}

function bloqueTransferencia(opciones: OpcionesPago): string {
  const cuentas = opciones.cuentas
    .map(
      (cuenta) =>
        `<li>${sanitizeHtmlText(cuenta.banco)} - ${cuenta.tipoCuenta === "corriente" ? "Corriente" : "Ahorro"} - ` +
        `${sanitizeHtmlText(cuenta.titular)} - <strong>${sanitizeHtmlText(cuenta.numeroCuenta)}</strong></li>`,
    )
    .join("");
  return (
    `<p><strong>Transferencia bancaria:</strong> usa como concepto "${sanitizeHtmlText(opciones.conceptoSugerido)}" ` +
    `y envía tu comprobante por WhatsApp o correo.</p><ul>${cuentas}</ul>`
  );
}

export function construirBloquePagoHtml(opciones: OpcionesPago): string {
  const secciones: string[] = [];
  if (opciones.linkPagoWompi && validateHttpsUrl(opciones.linkPagoWompi)) {
    secciones.push(bloqueTarjeta(opciones.linkPagoWompi));
  }
  if (opciones.cuentas.length > 0) {
    secciones.push(bloqueTransferencia(opciones));
  }
  if (opciones.instruccionesEfectivo) {
    secciones.push(`<p><strong>Efectivo:</strong> ${sanitizeHtmlText(opciones.instruccionesEfectivo)}</p>`);
  }
  if (secciones.length === 0) {
    return "<p><strong>Pago:</strong> la administración te contactará para coordinar el pago.</p>";
  }
  return `<p><strong>Formas de pago disponibles:</strong></p>${secciones.join("")}`;
}
