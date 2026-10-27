/**
 * Plantillas Word: contrato, propuesta y recibo — Irkana / Sistema Patagonia
 */
import {
  AlignmentType,
  Document,
  HeadingLevel,
  Packer,
  Paragraph,
  TextRun,
} from 'docx';
import { mkdir, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { INTEGRANTES, MARCA, PRODUCTO, VENTA } from './marca.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'anexos');
const GREEN = '1B5E3B';
const DARK = '2C1810';
const PRECIO = VENTA.precio;

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: opts.after ?? 140, before: opts.before ?? 0 },
    alignment: opts.align,
    children: [
      new TextRun({
        text,
        font: 'Calibri',
        size: opts.size ?? 22,
        bold: opts.bold,
        italics: opts.italics,
        color: opts.color ?? DARK,
      }),
    ],
  });
}

function h(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 280, after: 160 },
    children: [new TextRun({ text, font: 'Calibri', bold: true, size: 26, color: GREEN })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 220, after: 120 },
    children: [new TextRun({ text, font: 'Calibri', bold: true, size: 22, color: GREEN })],
  });
}

async function writeDoc(fileName, children) {
  const doc = new Document({
    sections: [
      {
        properties: { page: { margin: { top: 720, right: 720, bottom: 720, left: 720 } } },
        children,
      },
    ],
  });
  const buf = await Packer.toBuffer(doc);
  const full = path.join(outDir, fileName);
  await writeFile(full, buf);
  console.log(`Anexo: ${full}`);
}

const nombresEquipo = INTEGRANTES.map((i) => i.nombre).join('; ');

async function contrato() {
  await writeDoc('Contrato_Licencia_Patagonia.docx', [
    p('CONTRATO DE LICENCIA DE USO DE SOFTWARE', {
      align: AlignmentType.CENTER,
      bold: true,
      size: 28,
      color: GREEN,
      after: 200,
    }),
    p(`Producto: Sistema ${PRODUCTO} — administrativo para tour operadoras`),
    p(`Licenciante (Marca ${MARCA}): ${nombresEquipo}`),
    p(`Licenciatario (Cliente): ${VENTA.cliente} / ${VENTA.ceo}`),
    p(`Fecha: ${VENTA.fecha}`),
    p('Ciudad: El Salvador'),

    h('1. Objeto'),
    p(
      `El Licenciante otorga al Licenciatario una licencia no exclusiva, intransferible y perpetua de uso del software Sistema ${PRODUCTO} (panel web administrativo), incluyendo los módulos de vagos, plantillas, tours, guías, transporte, compras, calendario, reportes, notificaciones y configuración, en el alcance acordado en la propuesta comercial.`,
    ),

    h('2. Precio y forma de pago'),
    p(
      `Precio total de la licencia: USD $${PRECIO} (ochocientos dólares de los Estados Unidos de América).`,
    ),
    p('Forma de pago: transferencia bancaria.'),
    p(`Fecha de pago / venta: ${VENTA.fecha}.`),
    p('La evidencia de pago es el comprobante de transferencia (Anexo E del informe).'),

    h('3. Entregables incluidos'),
    p('• Acceso al sistema en producción (URL y credenciales de administrador).'),
    p('• Capacitación inicial acordada con el cliente.'),
    p('• Configuración inicial orientada a la operación de SoyVago.'),
    p('• Manual de usuario resumido en PDF.'),
    p('• Soporte correctivo por 30 días posteriores a la entrega.'),

    h('4. Exclusiones'),
    p(
      'No incluye desarrollo de website comercial, integración de pasarela de pago (rechazados por el cliente en la negociación), desarrollo de módulos nuevos fuera del alcance, ni migración masiva de datos históricos salvo acuerdo escrito.',
    ),
    p(
      'Si en el futuro se requiere infraestructura de hosting de pago más robusta, se negociará nuevamente con el cliente.',
    ),

    h('5. Propiedad intelectual'),
    p(
      `El código fuente, la marca ${MARCA} y los diseños del producto pertenecen al Licenciante. El Licenciatario adquiere el derecho de uso del Sistema ${PRODUCTO}, no la propiedad del código. Los datos de negocio ingresados por SoyVago pertenecen a SoyVago.`,
    ),

    h('6. Datos personales y confidencialidad'),
    p(
      'Ambas partes tratarán los datos personales de participantes (vagos) conforme a la legislación salvadoreña aplicable. El Licenciante aplicará controles técnicos (roles, reglas de acceso). El Licenciatario es responsable del uso legítimo de los datos que captura.',
    ),

    h('7. Disponibilidad y limitaciones'),
    p(
      'El servicio depende de infraestructura de terceros (Firebase/Google). El Licenciante no garantiza disponibilidad 100 % y no responde por interrupciones de esos proveedores. Se informará de mantenimientos programados cuando sea posible.',
    ),

    h('8. Aceptación'),
    p(
      'Al firmar, las partes aceptan este contrato y la propuesta comercial anexa. La venta se considera cerrada con el acuerdo de ambas partes.',
    ),
    p(''),
    p(`Por el Licenciante (${MARCA}): ______________________    Fecha: ${VENTA.fechaCorta}`),
    p(`Nombre: representante del equipo ${MARCA}`),
    p(''),
    p(
      `Por el Licenciatario (${VENTA.cliente}): ______________________    Fecha: ${VENTA.fechaCorta}`,
    ),
    p(`Nombre: ${VENTA.ceo}`),
  ]);
}

async function propuesta() {
  await writeDoc('Propuesta_Comercial_Patagonia.docx', [
    p(MARCA, { align: AlignmentType.CENTER, bold: true, size: 32, color: GREEN, after: 40 }),
    p(`Propuesta comercial — Sistema ${PRODUCTO}`, {
      align: AlignmentType.CENTER,
      size: 24,
      after: 200,
    }),
    p(`Para: ${VENTA.cliente}`),
    p(`Atención: ${VENTA.ceo}, CEO`),
    p('Instagram: @soyvago.sv'),
    p(`De: ${MARCA} — ${nombresEquipo}`),
    p(`Fecha: ${VENTA.fecha}`),
    p('Estado: Aceptada / venta cerrada'),

    h2('1. Entendemos su operación'),
    p(
      'SoyVago organiza experiencias de aventura y necesita control de cupos, abonos, guías, transporte y comunicación con los vagos sin depender solo de WhatsApp y hojas de cálculo.',
    ),

    h2('2. Qué entregamos'),
    p(
      `Licencia de uso del Sistema ${PRODUCTO}, construido a medida para SoyVago. Panel web con:`,
    ),
    p('• Gestión de vagos e inscripciones'),
    p('• Plantillas y ocurrencias de tours'),
    p('• Pagos parciales/totales con comprobantes (registro manual; sin pasarela)'),
    p('• Guías, transporte y compras por tour'),
    p('• Calendario, dashboard y reportes PDF'),
    p('• Recordatorios por email y carpetas de fotos en Drive'),
    p(
      'No incluye website comercial ni pasarela de pago, conforme a lo acordado con el cliente.',
    ),

    h2('3. Inversión'),
    p(`Licencia única: USD $${PRECIO}`),
    p('Incluye: acceso, capacitación inicial y soporte correctivo según contrato.'),
    p('Hosting inicial: Firebase en plan gratuito. Si se requiere algo más robusto, se negociará.'),

    h2('4. Visión'),
    p(
      `${MARCA} contempla crear, a partir de esta base, una versión más robusta y multi-empresa orientada a todo el mercado de tour operadoras en El Salvador.`,
    ),

    h2('5. Canal y cierre'),
    p(`Canal: ${VENTA.canal}. Fecha de venta: ${VENTA.fecha}.`),

    h2('6. Aceptación'),
    p('La presente propuesta fue aceptada por ambas partes.'),
    p(''),
    p(`Firma SoyVago: ______________________    Fecha: ${VENTA.fechaCorta}`),
    p(`Firma ${MARCA}: ______________________    Fecha: ${VENTA.fechaCorta}`),
  ]);
}

async function recibo() {
  await writeDoc('Recibo_Venta_Patagonia.docx', [
    p('RECIBO DE PAGO', {
      align: AlignmentType.CENTER,
      bold: true,
      size: 28,
      color: GREEN,
      after: 200,
    }),
    p(`Fecha: ${VENTA.fecha}`),
    p(''),
    p(`Recibí(mos) de: ${VENTA.cliente} / ${VENTA.ceo}`),
    p(`La cantidad de: USD $${PRECIO} (ochocientos 00/100 dólares)`),
    p(
      `Por concepto de: Licencia de uso del Sistema ${PRODUCTO} — software administrativo para tour operadoras, desarrollado por ${MARCA}.`,
    ),
    p('Forma de pago: transferencia bancaria'),
    p('Referencia: ver comprobante de transferencia (Anexo E del informe)'),
    p(''),
    p(`Emisor (Licenciante — ${MARCA}):`),
    p(`Equipo: ${nombresEquipo}`),
    p('Firma: ______________________'),
    p(''),
    p('Receptor (Cliente) — acuse:'),
    p(`Nombre: ${VENTA.ceo} / ${VENTA.cliente}`),
    p('Firma: ______________________'),
    p(''),
    p('Este recibo forma parte de la evidencia de venta del Reto Ventas.', {
      italics: true,
      size: 18,
    }),
  ]);
}

await mkdir(outDir, { recursive: true });
await contrato();
await propuesta();
await recibo();
console.log('Anexos generados.');
