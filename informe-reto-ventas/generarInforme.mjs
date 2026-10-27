/**
 * Informe final Reto Ventas — Irkana / Sistema Patagonia × SoyVago
 */
import {
  AlignmentType,
  BorderStyle,
  Document,
  Footer,
  Header,
  HeadingLevel,
  Packer,
  PageNumber,
  Paragraph,
  Table,
  TableCell,
  TableRow,
  TextRun,
  WidthType,
} from 'docx';
import { writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import {
  IDENTIDAD,
  INTEGRANTES,
  MARCA,
  PRODUCTO,
  UNIVERSIDAD,
  VENTA,
} from './marca.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outFile = path.join(__dirname, 'Informe_Reto_Ventas_SoyVago.docx');

const GREEN = '1B5E3B';
const DARK = '2C1810';
const LIGHT = 'F4F7F5';
const WHITE = 'FFFFFF';

function p(text, opts = {}) {
  return new Paragraph({
    spacing: { after: opts.after ?? 160, before: opts.before ?? 0 },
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

function runs(parts, spacing = {}) {
  return new Paragraph({
    spacing: { after: 160, ...spacing },
    children: parts.map(
      (part) =>
        new TextRun({
          text: part.text,
          font: 'Calibri',
          size: part.size ?? 22,
          bold: part.bold,
          italics: part.italics,
          color: part.color ?? DARK,
        }),
    ),
  });
}

function h1(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_1,
    spacing: { before: 360, after: 200 },
    children: [new TextRun({ text, font: 'Calibri', bold: true, size: 28, color: GREEN })],
  });
}

function h2(text) {
  return new Paragraph({
    heading: HeadingLevel.HEADING_2,
    spacing: { before: 280, after: 140 },
    children: [new TextRun({ text, font: 'Calibri', bold: true, size: 24, color: GREEN })],
  });
}

function bullet(text) {
  return new Paragraph({
    spacing: { after: 80 },
    indent: { left: 360 },
    children: [new TextRun({ text: `• ${text}`, font: 'Calibri', size: 22, color: DARK })],
  });
}

function cell(text, opts = {}) {
  return new TableCell({
    width: { size: opts.width ?? 2000, type: WidthType.DXA },
    shading: opts.header ? { fill: GREEN } : opts.alt ? { fill: LIGHT } : undefined,
    borders: {
      top: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
      bottom: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
      left: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
      right: { style: BorderStyle.SINGLE, size: 4, color: 'CCCCCC' },
    },
    children: [
      new Paragraph({
        children: [
          new TextRun({
            text: String(text ?? ''),
            font: 'Calibri',
            size: opts.size ?? 18,
            bold: opts.header || opts.bold,
            color: opts.header ? WHITE : DARK,
          }),
        ],
      }),
    ],
  });
}

function table(headers, rows, colWidths) {
  const widths = colWidths ?? headers.map(() => Math.floor(9000 / headers.length));
  return new Table({
    width: { size: 9000, type: WidthType.DXA },
    rows: [
      new TableRow({
        children: headers.map((h, i) => cell(h, { header: true, width: widths[i] })),
      }),
      ...rows.map(
        (row, ri) =>
          new TableRow({
            children: row.map((v, i) => cell(v, { width: widths[i], alt: ri % 2 === 1 })),
          }),
      ),
    ],
  });
}

/** Recuadro discreto para pegar evidencia (sin marcadores de relleno). */
function anexoBox(titulo, altura = 1400) {
  return new Table({
    width: { size: 9000, type: WidthType.DXA },
    rows: [
      new TableRow({
        height: { value: altura, rule: 'atLeast' },
        children: [
          new TableCell({
            width: { size: 9000, type: WidthType.DXA },
            borders: {
              top: { style: BorderStyle.DASHED, size: 8, color: GREEN },
              bottom: { style: BorderStyle.DASHED, size: 8, color: GREEN },
              left: { style: BorderStyle.DASHED, size: 8, color: GREEN },
              right: { style: BorderStyle.DASHED, size: 8, color: GREEN },
            },
            shading: { fill: LIGHT },
            children: [
              new Paragraph({
                spacing: { before: 120, after: 80 },
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: titulo,
                    font: 'Calibri',
                    size: 20,
                    bold: true,
                    color: GREEN,
                  }),
                ],
              }),
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({
                    text: '(Pegar imagen o PDF aquí)',
                    font: 'Calibri',
                    size: 16,
                    italics: true,
                    color: '888888',
                  }),
                ],
              }),
            ],
          }),
        ],
      }),
    ],
  });
}

function pageBreak() {
  return new Paragraph({ children: [], pageBreakBefore: true });
}

function buildDocument() {
  const children = [
    // —— PORTADA ——
    p(UNIVERSIDAD.nombre, { align: AlignmentType.CENTER, size: 26, bold: true, after: 80 }),
    p(UNIVERSIDAD.facultad, { align: AlignmentType.CENTER, size: 22, after: 80 }),
    p(`Materia: ${UNIVERSIDAD.materia}`, { align: AlignmentType.CENTER, size: 20, after: 200 }),
    p('INFORME DEL RETO VENTAS', {
      align: AlignmentType.CENTER,
      size: 36,
      bold: true,
      color: GREEN,
      after: 80,
    }),
    p('Comercialización de Nuevos Productos', { align: AlignmentType.CENTER, size: 26, after: 200 }),
    p(`Marca: ${MARCA}`, { align: AlignmentType.CENTER, size: 26, bold: true, after: 40 }),
    p(`Producto: Sistema ${PRODUCTO}`, { align: AlignmentType.CENTER, size: 24, after: 80 }),
    p('Cliente: SoyVago (https://www.instagram.com/soyvago.sv/)', {
      align: AlignmentType.CENTER,
      size: 22,
      after: 40,
    }),
    p(`Precio de venta: USD $${VENTA.precio}`, {
      align: AlignmentType.CENTER,
      size: 22,
      bold: true,
      after: 200,
    }),
    p(`Docente: ${UNIVERSIDAD.docente}`, { align: AlignmentType.CENTER, size: 20, after: 160 }),
    p('Integrantes', { align: AlignmentType.CENTER, size: 20, bold: true, after: 80 }),
    table(
      ['Nombre', 'Carné'],
      INTEGRANTES.map((i) => [i.nombre, i.carne]),
      [6500, 2500],
    ),
    p(''),
    p(`Fecha de venta: ${VENTA.fecha}`, { align: AlignmentType.CENTER, size: 20, after: 40 }),
    p('Fecha de entrega: 3 de noviembre de 2026', { align: AlignmentType.CENTER, size: 20, after: 40 }),
    p('Exposiciones desde: 4 de noviembre de 2026', { align: AlignmentType.CENTER, size: 20 }),

    pageBreak(),

    // —— 1. RESUMEN EJECUTIVO ——
    h1('1. Resumen ejecutivo'),
    p(
      `${PRODUCTO} es un sistema web administrativo diseñado para tour operadoras de aventura. Centraliza la gestión de clientes (vagos), plantillas y ocurrencias de tours, guías, transporte, compras, pagos, recordatorios automáticos, carpetas fotográficas en Google Drive y reportes PDF. Fue desarrollado por la marca ${MARCA} y construido a medida para SoyVago.`,
    ),
    p(
      `El cliente es SoyVago, marca de turismo de aventura en El Salvador dirigida por el CEO Eduardo Rodríguez. La venta está cerrada: ambas partes acordaron la licencia del sistema ${PRODUCTO} por USD $${VENTA.precio}. La fecha de venta es el miércoles ${VENTA.fecha}. El canal fue venta directa con comunicación por WhatsApp.`,
    ),
    p(
      `El costo comercial documentado fue USD $${VENTA.costoCursor} (suscripción Cursor Pro, un mes). El hosting se realizó de forma gratuita en Firebase. La ganancia neta es USD $${VENTA.gananciaNeta}, que supera la meta del reto de $${VENTA.metaReto} (520 % de la meta).`,
    ),
    p(
      'La docente autorizó que el producto del reto sea un software, por lo que este informe adapta los entregables de las bases a esa modalidad.',
    ),
    runs([
      { text: 'Estado de la venta: ', bold: true },
      { text: `Cerrada — acuerdo de ambas partes (${VENTA.fechaCorta}).` },
    ]),
    runs([
      { text: 'Ganancia neta: ', bold: true },
      { text: `$${VENTA.precio} − $${VENTA.costoCursor} = $${VENTA.gananciaNeta}.` },
    ]),

    // —— 2. MARCA ——
    h1('2. Creación de la marca'),
    h2('2.1 Marca y producto'),
    runs([{ text: 'Marca: ', bold: true }, { text: `${MARCA} — equipo desarrollador y comercializador.` }]),
    p(IDENTIDAD.justificacionMarca),
    runs([
      { text: 'Producto: ', bold: true },
      { text: `Sistema ${PRODUCTO} — software administrativo para tour operadoras.` },
    ]),
    p(IDENTIDAD.justificacionProducto),
    h2('2.2 Identidad visual'),
    runs([{ text: 'Eslogan: ', bold: true }, { text: IDENTIDAD.eslogan }]),
    runs([{ text: 'Concepto de logotipo: ', bold: true }, { text: IDENTIDAD.conceptoLogo }]),
    runs([{ text: 'Tipografía títulos: ', bold: true }, { text: IDENTIDAD.tipografiaTitulos }]),
    runs([{ text: 'Tipografía cuerpo: ', bold: true }, { text: IDENTIDAD.tipografiaCuerpo }]),
    p('Paleta de colores:'),
    table(
      ['Nombre', 'HEX', 'Uso'],
      IDENTIDAD.paleta.map((c) => [c.nombre, c.hex, c.uso]),
      [2800, 1600, 4600],
    ),
    p(''),
    h2('2.3 Empaque y etiqueta (equivalencia digital)'),
    p(
      'Al tratarse de software, el empaque es la experiencia de entrega de la licencia. Equivalencias:',
    ),
    ...IDENTIDAD.empaqueDigital.map((e) => bullet(e)),
    p(''),
    anexoBox('Anexo H: Logo Irkana y capturas del sistema Patagonia', 1600),

    // —— 3. PRODUCTO ——
    h1('3. Descripción del producto'),
    h2('3.1 Problema que resuelve'),
    p(
      'Las tour operadoras pequeñas suelen gestionar inscripciones por WhatsApp, pagos en hojas de cálculo y recordatorios manuales. Eso genera errores de cupo, deudas sin seguimiento, olvidos de recordatorio y horas perdidas armando listados el día del tour. SoyVago necesitaba un panel interno (no una app para el cliente final) que unificara operación y finanzas.',
    ),
    h2('3.2 Solución Patagonia'),
    p(`Módulos del sistema ${PRODUCTO} entregado a SoyVago:`),
    bullet('Vagos: registro, búsqueda, historial, inscripción y pagos parciales/totales con comprobante.'),
    bullet('Plantillas y Tours: fichas reutilizables, ocurrencias con fecha, guía, transporte y cupos.'),
    bullet('Guías y Transporte: perfiles, documentos con alertas de vencimiento, asignación sin conflictos.'),
    bullet('Compras: gastos por tour y margen de ganancia en tiempo real.'),
    bullet('Calendario, Dashboard y Reportes: visión operativa y exportación PDF.'),
    bullet('Automatizaciones: email de confirmación con .ics, recordatorios 7d/1d, carpeta Drive, link de fotos.'),
    bullet('Registro público por link, respaldos, roles admin/guía y privacidad financiera por rol.'),
    h2('3.3 Arquitectura'),
    p(
      'Frontend: React 18 + TypeScript + Vite + Tailwind. Backend: Firebase (Firestore, Auth, Storage, Cloud Functions) y Firebase Hosting. Integraciones: Gmail API, Google Drive API, jsPDF. El despliegue inicial opera en el plan gratuito de Firebase.',
    ),
    h2('3.4 Beneficio'),
    p(
      'Estimación de valor: 2 a 4 horas ahorradas por ocurrencia de tour en cobros, listados y recordatorios. Con varias salidas al mes, el retorno de la licencia de $800 se percibe en pocos meses de operación, además del control de deudas y la imagen profesional ante los vagos.',
    ),

    // —— 4. PROYECCIONES ——
    h1('4. Proyecciones de venta (dashboard)'),
    p(
      'Las proyecciones se presentan en el anexo A: dashboard/Proyecciones_SoyVago.xlsx, con hojas de Resumen, Costeo, Equilibrio, ProyeccionSemanal, ProyectadoVsReal y Escalamiento.',
    ),
    h2('4.1 Costeo unitario y precio'),
    table(
      ['Concepto', 'Monto (USD)'],
      [
        ['Precio de venta acordado', `$${VENTA.precio}`],
        ['Costo comercial (Cursor Pro, 1 mes)', `$${VENTA.costoCursor}`],
        ['Hosting Firebase (plan gratuito)', '$0'],
        ['Margen unitario / ganancia neta', `$${VENTA.gananciaNeta}`],
        ['Meta de ganancia neta del reto', `$${VENTA.metaReto}`],
        ['Unidades necesarias para la meta', '1 licencia'],
      ],
      [5500, 3500],
    ),
    p(''),
    p(
      'El desarrollo del software es trabajo del equipo Irkana. En el estado de resultados del reto solo se contabilizan los costos de comercialización documentados (Cursor Pro).',
    ),
    h2('4.2 Punto de equilibrio'),
    p(
      `Con precio $${VENTA.precio} y costo comercial $${VENTA.costoCursor}, el punto de equilibrio es 1 unidad. Una sola venta a SoyVago cubre y supera la meta de $${VENTA.metaReto}.`,
    ),
    h2('4.3 Proyección semanal'),
    p(
      `La fecha de venta es el miércoles ${VENTA.fecha}. Ese día se concretó el cierre comercial con SoyVago (acuerdo de ambas partes y canal de venta directa / WhatsApp).`,
    ),

    // —— 5. PLAN DE VENTA ——
    h1('5. Plan de venta y comercialización'),
    h2('5.1 Mercado meta'),
    p(
      'El comprador inmediato es SoyVago. A futuro, el mercado meta se amplía a tour operadoras y colectivos de senderismo en El Salvador que manejan varias salidas al mes, cobran anticipos y necesitan control de cupos y pagos.',
    ),
    h2('5.2 Propuesta de valor'),
    p(
      `Se vende el sistema ${PRODUCTO} construido a medida para SoyVago: adapta el lenguaje del negocio (vagos, ocurrencias, guías, transporte) y automatiza recordatorios y carpetas de fotos. ${MARCA} contempla, como siguiente etapa, una versión más robusta y multi-empresa orientada a todo el mercado de tour operadoras del país, reutilizando la base de ${PRODUCTO} y escalando módulos, seguridad y operación.`,
    ),
    h2('5.3 Competencia y precios observados'),
    table(
      ['Alternativa', 'Tipo', 'Precio observado / estimado', 'Brecha vs Patagonia'],
      [
        ['WhatsApp + Excel', 'Manual', '$0 + horas', 'Sin automatización ni control de deudas'],
        [
          'Bokun / Rezdy / FareHarbor',
          'SaaS global',
          'Desde ~$50–150+/mes',
          'En inglés, pensados en OTA, costo recurrente',
        ],
        ['Checkfront', 'SaaS', 'Planes mensuales', 'Genérico; no adapta el flujo de SoyVago'],
        ['Desarrollo a la medida local', 'Proyecto', '$2,000–$8,000+', 'Más caro; plazos largos'],
        [
          `Patagonia (Irkana)`,
          'Licencia a medida',
          `$${VENTA.precio} (una vez)`,
          'Hecho para SoyVago; base para escalar al mercado SV',
        ],
      ],
      [2200, 1400, 2400, 3000],
    ),
    p(''),
    h2('5.4 Canales de venta'),
    bullet('Venta directa con el CEO Eduardo Rodríguez.'),
    bullet('Comunicación y seguimiento por WhatsApp.'),
    h2('5.5 Estrategia de comunicación'),
    p(
      'Mensaje central: orden operativo sin pelear con Excel el día del tour. La prueba fue una demo alineada a la operación real de SoyVago. Las objeciones (website y pasarela de pago) se resolvieron acotando el alcance a lo que el cliente podía adoptar ahora.',
    ),
    h2('5.6 Pitch de venta (30 segundos)'),
    p(
      `"SoyVago ya llena tours; lo que falta es orden. ${PRODUCTO}, de ${MARCA}, es el panel donde registran vagos, cobran abonos, ven quién debe, asignan guía y transporte, y mandan recordatorios solos. Una licencia a $${VENTA.precio}, hecha a medida para su operación. ¿Cerramos y les dejamos listos para el próximo tour?"`,
      { italics: true },
    ),

    // —— 6. REGISTRO DE VENTAS ——
    h1('6. Registro de ventas'),
    p(
      'Formato de las bases. Se documentó el 100 % de las ventas (1 de 1). Evidencias: comprobante de transferencia y acuerdo firmado.',
    ),
    table(
      ['N.º', 'Fecha', 'Producto', 'Cant.', 'P. unit. ($)', 'Total ($)', 'Canal', 'Evidencia'],
      [
        [
          '1',
          VENTA.fechaCorta,
          `Sistema ${PRODUCTO}`,
          '1',
          String(VENTA.precio),
          String(VENTA.precio),
          VENTA.canal,
          'Sí',
        ],
      ],
      [600, 1100, 1600, 700, 1100, 1000, 1800, 1100],
    ),
    p(''),
    p('Evidencia de la venta 1:'),
    p(''),
    anexoBox('Anexo E: Comprobante de transferencia', 1500),
    p(''),
    anexoBox('Anexo F: Acuerdo firmado', 1500),

    // —— 7. RECHAZOS ——
    h1('7. Registro de rechazos'),
    p(
      'Durante la negociación, SoyVago rechazó dos ampliaciones de alcance. Ambas se documentan y se usaron para ajustar la propuesta final.',
    ),
    table(
      ['N.º', 'Fecha', 'Lugar o canal', 'Producto ofrecido', 'Razón del rechazo', 'Qué cambiaron'],
      [
        [
          '1',
          'Semana 19–25 oct 2026',
          'WhatsApp / venta directa',
          'Website comercial para SoyVago',
          'El cliente especificó que, de momento, solo quiere el sistema administrativo',
          'Se excluyó el website del alcance; queda como oportunidad futura',
        ],
        [
          '2',
          'Semana 19–25 oct 2026',
          'WhatsApp / venta directa',
          'Integración de pasarela de pago',
          'La comisión de la pasarela aún no es sostenible para el cliente',
          'Se mantiene el registro manual de pagos con comprobante en Patagonia',
        ],
      ],
      [600, 1400, 1400, 1600, 2000, 2000],
    ),
    p(''),
    p(
      'Análisis: acotar el alcance a lo que SoyVago puede operar hoy (sistema sin website ni pasarela) permitió cerrar la venta el 28 de octubre. El website y la pasarela quedan en la hoja de ruta de Irkana para cuando el cliente esté listo o para la versión multi-empresa orientada al mercado nacional.',
    ),

    // —— 8. INVERSIÓN ——
    h1('8. Inversión, reinversión y estado de resultados'),
    h2('8.1 Registro de gastos'),
    table(
      ['N.º', 'Fecha', 'Lugar', 'Detalle', 'Monto ($)', 'Comprobante'],
      [
        [
          '1',
          'Octubre 2026',
          'Cursor (online)',
          'Suscripción Cursor Pro (1 mes)',
          String(VENTA.costoCursor),
          'Anexo G',
        ],
        [
          '2',
          'Octubre 2026',
          'Firebase',
          'Hosting y servicios (plan gratuito)',
          '0',
          'Plan Spark / gratuito',
        ],
      ],
      [600, 1200, 1400, 2400, 1000, 2400],
    ),
    p(''),
    p(
      'Si en el futuro se requiere infraestructura más robusta (por ejemplo, plan Blaze de Firebase u otros servicios de pago), se negociará nuevamente con el cliente.',
    ),
    p(''),
    anexoBox('Anexo G: Factura / comprobante Cursor Pro', 1400),
    p(''),
    h2('8.2 Estado de resultados final'),
    table(
      ['Concepto', 'Monto (USD)'],
      [
        ['(+) Ventas totales', `$${VENTA.precio}`],
        ['(−) Costos totales documentados', `$${VENTA.costoCursor}`],
        ['(=) Ganancia neta', `$${VENTA.gananciaNeta}`],
        ['Meta del reto', `$${VENTA.metaReto}`],
        ['Resultado vs meta', `${((VENTA.gananciaNeta / VENTA.metaReto) * 100).toFixed(0)} % ($${VENTA.gananciaNeta} ÷ $${VENTA.metaReto})`],
      ],
      [5500, 3500],
    ),
    p(''),
    p(
      'La venta está documentada al 100 % (comprobante de transferencia y acuerdo firmado). Por tanto, el total de ventas cuenta para el cálculo de la ganancia.',
    ),

    // —— 9. PROYECTADO VS REAL ——
    h1('9. Proyectado contra real'),
    table(
      ['Métrica', 'Proyectado', 'Real', 'Ajuste'],
      [
        ['Clientes contactados', '1', '1', 'Enfoque en SoyVago'],
        ['Propuestas enviadas', '1', '1', 'Propuesta a medida'],
        ['Cierres (licencias)', '1', '1', 'Acuerdo de ambas partes'],
        ['Ingresos (USD)', `$${VENTA.precio}`, `$${VENTA.precio}`, 'Precio fijo negociado'],
        ['Costos comerciales (USD)', '$50', `$${VENTA.costoCursor}`, 'Solo Cursor Pro; hosting gratis'],
        ['Ganancia neta (USD)', '$750', `$${VENTA.gananciaNeta}`, 'Superó la proyección y la meta'],
        [
          'Fecha de cierre',
          'Semana 26 oct–2 nov',
          VENTA.fechaCorta,
          'Cierre el miércoles 28 de octubre',
        ],
      ],
      [2400, 1800, 1800, 3000],
    ),
    p(''),
    p(
      'Decisiones de ajuste: se fijó el precio en $800; se excluyeron website y pasarela de pago tras los rechazos documentados; se mantuvo el hosting en Firebase gratuito, con la salvedad de renegociar si se necesita algo más robusto. El costo real ($20) fue menor al proyectado ($50), lo que elevó la ganancia neta a $780.',
    ),

    // —— 10. NORMATIVA ——
    h1('10. Cumplimiento normativo y legal (adaptado a software)'),
    p(
      'Las bases piden normativa sanitaria para alimentos. Al ser software autorizado por la docente, se aplica el marco legal del producto digital y del tratamiento de datos.',
    ),
    h2('10.1 Protección de datos personales'),
    p(
      'El sistema almacena datos de identidad y contacto (nombre, DUI, teléfono, email), contactos de emergencia y, cuando aplica, restricciones médicas de participantes. Se actúa bajo principios de la Ley de Protección de Datos Personales de El Salvador (2024): minimización, finalidad, seguridad y acceso restringido por roles (admin vs guía). Los guías ven solo lo necesario para la operación del tour.',
    ),
    h2('10.2 Documentación comercial'),
    p(
      'La venta se respalda con el acuerdo firmado entre Irkana y SoyVago, y con el comprobante de transferencia por USD $800 (Anexos E y F).',
    ),
    h2('10.3 Propiedad intelectual'),
    bullet('Código y diseños de UI propios del equipo Irkana.'),
    bullet(`Logo e identidad ${MARCA} originales, sin personajes ni logos de marcas ajenas.`),
    bullet(
      'Dependencias de código abierto (React, Firebase SDK, etc.) bajo licencias MIT/Apache; no se redistribuye propiedad intelectual ajena como propia.',
    ),
    bullet(
      'El desarrollo utilizó Cursor como herramienta de programación asistida; la arquitectura, reglas de negocio, diseño y marca fueron definidos por el equipo.',
    ),
    h2('10.4 Términos de Google / Firebase'),
    p(
      'El hosting y las APIs (Gmail, Drive) se usan conforme a los términos de Google Cloud/Firebase. Las cuentas de servicio y reglas de Firestore limitan el acceso no autorizado.',
    ),
    h2('10.5 Calidad y seguridad (equivalencia de buenas prácticas)'),
    bullet('Reglas de seguridad Firestore y Storage por rol.'),
    bullet('Pruebas automatizadas (Vitest) en lógica crítica.'),
    bullet('Respaldos y restauración del sistema.'),
    bullet('CI/CD (GitHub Actions) para despliegues controlados.'),

    // —— 11. CONCLUSIONES (antes 12; se eliminó la exposición) ——
    h1('11. Conclusiones y aprendizajes'),
    p(
      `El reto permitió recorrer un ciclo real de comercialización de un producto digital: definir la marca ${MARCA}, presentar el producto ${PRODUCTO}, fijar precio, negociar con SoyVago y documentar la venta cerrada el ${VENTA.fechaCorta}. La licencia a $${VENTA.precio}, con costo comercial de $${VENTA.costoCursor}, genera $${VENTA.gananciaNeta} de ganancia neta y supera la meta de $${VENTA.metaReto}.`,
    ),
    p(
      'Aprendizajes: (1) acotar el alcance (sin website ni pasarela) fue clave para cerrar; (2) en software el empaque es la experiencia de entrega; (3) documentar rechazos mejora la propuesta; (4) una sola venta B2B exige evidencia completa, y en este caso se documentó al 100 %.',
    ),
    p(
      `${MARCA} deja abierta la visión de una versión más robusta de ${PRODUCTO} para el mercado nacional de tour operadoras, una vez validada la operación con SoyVago.`,
    ),

    // —— 12. ANEXOS ——
    h1('12. Anexos'),
    bullet('A. Dashboard Excel: dashboard/Proyecciones_SoyVago.xlsx'),
    bullet('B. Contrato / acuerdo de licencia: anexos/Contrato_Licencia_Patagonia.docx'),
    bullet('C. Propuesta comercial: anexos/Propuesta_Comercial_Patagonia.docx'),
    bullet('D. Recibo: anexos/Recibo_Venta_Patagonia.docx'),
    bullet('E. Comprobante de transferencia (pegado en sección 6).'),
    bullet('F. Acuerdo firmado (pegado en sección 6).'),
    bullet('G. Factura / comprobante Cursor Pro (pegado en sección 8).'),
    bullet('H. Logo Irkana y capturas del sistema Patagonia (pegado en sección 2).'),

    // —— 13. DECLARACIÓN ——
    h1('13. Declaración del equipo'),
    p(
      `Declaramos que los diseños de marca ${MARCA} son originales, que el producto comercializado es el sistema ${PRODUCTO}, y que la información de ventas e inversión se respalda con el comprobante de transferencia, el acuerdo firmado y el comprobante de Cursor Pro.`,
    ),
    p('Firmas:'),
    p(''),
    ...INTEGRANTES.flatMap((i) => [
      p(`${i.nombre} (${i.carne})`),
      p('Firma: ______________________________    Fecha: __________'),
      p(''),
    ]),
  ];

  return new Document({
    sections: [
      {
        properties: {
          page: {
            margin: { top: 720, right: 720, bottom: 720, left: 720 },
          },
        },
        headers: {
          default: new Header({
            children: [
              new Paragraph({
                children: [
                  new TextRun({
                    text: `${MARCA}  ·  Sistema ${PRODUCTO}  ·  SoyVago`,
                    font: 'Calibri',
                    size: 16,
                    color: GREEN,
                  }),
                ],
              }),
            ],
          }),
        },
        footers: {
          default: new Footer({
            children: [
              new Paragraph({
                alignment: AlignmentType.CENTER,
                children: [
                  new TextRun({ text: 'Página ', font: 'Calibri', size: 16, color: '666666' }),
                  new TextRun({
                    children: [PageNumber.CURRENT],
                    font: 'Calibri',
                    size: 16,
                    color: '666666',
                  }),
                  new TextRun({ text: ' de ', font: 'Calibri', size: 16, color: '666666' }),
                  new TextRun({
                    children: [PageNumber.TOTAL_PAGES],
                    font: 'Calibri',
                    size: 16,
                    color: '666666',
                  }),
                ],
              }),
            ],
          }),
        },
        children,
      },
    ],
  });
}

const doc = buildDocument();
const buffer = await Packer.toBuffer(doc);
try {
  await writeFile(outFile, buffer);
  console.log(`Informe generado: ${outFile}`);
} catch (err) {
  if (err && (err.code === 'EBUSY' || err.code === 'EPERM')) {
    const fallback = path.join(__dirname, 'Informe_Reto_Ventas_SoyVago_nuevo.docx');
    await writeFile(fallback, buffer);
    console.log(`Archivo bloqueado. Informe generado en: ${fallback}`);
    console.log('Cierre Word y renombre el archivo a Informe_Reto_Ventas_SoyVago.docx');
  } else {
    throw err;
  }
}
