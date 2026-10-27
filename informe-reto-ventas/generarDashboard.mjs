/**
 * Genera Proyecciones_SoyVago.xlsx — Irkana / Sistema Patagonia
 */
import ExcelJS from 'exceljs';
import { mkdir } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MARCA, PRODUCTO, VENTA } from './marca.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const outDir = path.join(__dirname, 'dashboard');
const outFile = path.join(outDir, 'Proyecciones_SoyVago.xlsx');

const PRECIO_VENTA = VENTA.precio;

const COSTOS = [
  {
    concepto: 'Suscripción Cursor Pro (1 mes)',
    monto: VENTA.costoCursor,
    comprobante: 'Anexo G — Factura Cursor Pro',
  },
  {
    concepto: 'Hosting Firebase (plan gratuito)',
    monto: VENTA.costoHosting,
    comprobante: 'Plan Spark / gratuito',
  },
];

async function main() {
  await mkdir(outDir, { recursive: true });
  const wb = new ExcelJS.Workbook();
  wb.creator = `${MARCA} — Sistema ${PRODUCTO} — Reto Ventas`;
  wb.created = new Date();

  buildResumen(wb);
  buildCosteo(wb);
  buildEquilibrio(wb);
  buildEmbudo(wb);
  buildProyectadoVsReal(wb);
  buildEscalamiento(wb);

  await wb.xlsx.writeFile(outFile);
  console.log(`Dashboard generado: ${outFile}`);
}

function styleHeader(row) {
  row.eachCell((cell) => {
    cell.font = { bold: true, color: { argb: 'FFFFFFFF' } };
    cell.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FF1B5E3B' } };
    cell.alignment = { vertical: 'middle', wrapText: true };
  });
}

function money(cell) {
  cell.numFmt = '"$"#,##0.00';
}

function buildResumen(wb) {
  const ws = wb.addWorksheet('Resumen', { views: [{ showGridLines: false }] });
  ws.getColumn(1).width = 42;
  ws.getColumn(2).width = 18;
  ws.getColumn(3).width = 36;

  ws.addRow([`Dashboard de proyecciones — ${MARCA} / Sistema ${PRODUCTO} × SoyVago`]);
  ws.getRow(1).font = { bold: true, size: 16, color: { argb: 'FF1B5E3B' } };
  ws.addRow(['Producto', `Sistema ${PRODUCTO} — administrativo de tours`]);
  ws.addRow(['Marca', MARCA]);
  ws.addRow(['Cliente', 'SoyVago (CEO Eduardo Rodríguez)']);
  ws.addRow(['Fecha de venta', VENTA.fecha]);
  ws.addRow(['Precio de venta (USD)', PRECIO_VENTA]);
  money(ws.getCell('B6'));
  ws.addRow([]);

  const h = ws.addRow(['Indicador', 'Valor', 'Nota']);
  styleHeader(h);

  ws.addRow(['Costo total de la venta', { formula: 'Costeo!B5' }, 'Cursor Pro + hosting gratis']);
  money(ws.getCell('B9'));
  ws.addRow(['Precio de venta', PRECIO_VENTA, 'Acordado con CEO']);
  money(ws.getCell('B10'));
  ws.addRow(['Margen / ganancia neta ($)', { formula: 'B10-B9' }, 'Resultado de la venta']);
  money(ws.getCell('B11'));
  ws.addRow(['Margen (%)', { formula: 'IF(B10=0,0,B11/B10)' }, '']);
  ws.getCell('B12').numFmt = '0.0%';
  ws.addRow(['Meta del reto (ganancia neta)', VENTA.metaReto, 'Bases del Reto Ventas']);
  money(ws.getCell('B13'));
  ws.addRow(['¿Cumple meta?', { formula: 'IF(B11>=B13,"SÍ","NO")' }, 'Una licencia alcanza la meta']);
  ws.addRow(['Punto de equilibrio (unidades)', { formula: 'Equilibrio!B6' }, '']);
  ws.addRow(['Unidades para $150 netos', { formula: 'Equilibrio!B7' }, '']);
  ws.addRow(['Estado de la venta', VENTA.estado, `Canal: ${VENTA.canal}`]);
}

function buildCosteo(wb) {
  const ws = wb.addWorksheet('Costeo');
  ws.getColumn(1).width = 48;
  ws.getColumn(2).width = 14;
  ws.getColumn(3).width = 40;

  const h = ws.addRow(['Concepto', 'Monto (USD)', 'Comprobante / evidencia']);
  styleHeader(h);

  COSTOS.forEach((c) => {
    const r = ws.addRow([c.concepto, c.monto, c.comprobante]);
    money(r.getCell(2));
  });

  // Filas 2..3 = costos; fila 4 vacía; fila 5 = total
  ws.addRow([]);
  const total = ws.addRow(['COSTO TOTAL', { formula: 'SUM(B2:B3)' }, 'Inversión documentada']);
  total.font = { bold: true };
  money(total.getCell(2));
  total.getCell(1).fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFF4F7F5' } };
}

function buildEquilibrio(wb) {
  const ws = wb.addWorksheet('Equilibrio');
  ws.getColumn(1).width = 48;
  ws.getColumn(2).width = 16;

  ws.addRow(['Punto de equilibrio y meta de $150']);
  ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF1B5E3B' } };
  ws.addRow([]);

  const h = ws.addRow(['Variable', 'Valor']);
  styleHeader(h);

  ws.addRow(['Precio de venta (P)', PRECIO_VENTA]);
  money(ws.getCell('B4'));
  ws.addRow(['Costo variable / unitario (CV)', { formula: 'Costeo!B5' }]);
  money(ws.getCell('B5'));
  ws.addRow([
    'Punto de equilibrio (unidades)',
    { formula: 'IF((B4-B5)<=0,"N/A",ROUNDUP(Costeo!B5/(B4-B5),0))' },
  ]);
  ws.addRow([
    'Unidades para $150 de ganancia neta',
    { formula: 'IF((B4-B5)<=0,"N/A",ROUNDUP(150/(B4-B5),0))' },
  ]);
  ws.addRow(['Margen unitario ($)', { formula: 'B4-B5' }]);
  money(ws.getCell('B8'));

  ws.addRow([]);
  ws.addRow(['Interpretación']);
  ws.getRow(10).font = { bold: true };
  ws.addRow([
    `Con precio $${PRECIO_VENTA} y costo comercial $${VENTA.costoCursor} (Cursor Pro), 1 licencia genera $${VENTA.gananciaNeta} de ganancia neta y supera la meta de $${VENTA.metaReto}. El hosting en Firebase es gratuito; si se requiere infraestructura de pago, se renegociará con el cliente.`,
  ]);
  ws.getRow(11).alignment = { wrapText: true };
  ws.getRow(11).height = 60;
}

function buildEmbudo(wb) {
  const ws = wb.addWorksheet('ProyeccionSemanal');
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 18;
  ws.getColumn(3).width = 14;
  ws.getColumn(4).width = 14;
  ws.getColumn(5).width = 16;
  ws.getColumn(6).width = 20;

  ws.addRow([`Proyección semanal — cierre ${VENTA.fecha}`]);
  ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF1B5E3B' } };
  ws.addRow([]);

  const h = ws.addRow([
    'Semana / fecha',
    'Prospectos',
    'Demos',
    'Propuestas',
    'Cierres',
    'Ingresos ($)',
  ]);
  styleHeader(h);

  const row = ws.addRow(['Miércoles 28 oct 2026 (venta)', 1, 1, 1, 1, PRECIO_VENTA]);
  money(row.getCell(6));

  const tot = ws.addRow([
    'TOTAL',
    { formula: 'SUM(B4:B4)' },
    { formula: 'SUM(C4:C4)' },
    { formula: 'SUM(D4:D4)' },
    { formula: 'SUM(E4:E4)' },
    { formula: 'SUM(F4:F4)' },
  ]);
  tot.font = { bold: true };
  money(tot.getCell(6));

  ws.addRow([]);
  ws.addRow([
    'Nota: la fecha de venta es el miércoles 28 de octubre de 2026. Canal: venta directa y WhatsApp.',
  ]);

  const chartSheet = wb.addWorksheet('GraficoEmbudo');
  chartSheet.getColumn(1).width = 28;
  chartSheet.getColumn(2).width = 18;
  chartSheet.addRow(['Fecha', 'Ingresos']);
  styleHeader(chartSheet.getRow(1));
  chartSheet.addRow(['28 oct 2026', { formula: 'ProyeccionSemanal!F4' }]);
  money(chartSheet.getCell('B2'));
  chartSheet.addRow([]);
  chartSheet.addRow([
    'Nota: cree un gráfico de columnas en Excel seleccionando A1:B2 si desea visualizarlo.',
  ]);
}

function buildProyectadoVsReal(wb) {
  const ws = wb.addWorksheet('ProyectadoVsReal');
  ws.getColumn(1).width = 28;
  ws.getColumn(2).width = 18;
  ws.getColumn(3).width = 18;
  ws.getColumn(4).width = 18;
  ws.getColumn(5).width = 42;

  ws.addRow(['Proyectado contra real']);
  ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF1B5E3B' } };
  ws.addRow([]);

  const h = ws.addRow(['Métrica', 'Proyectado', 'Real', 'Variación', 'Decisión / ajuste']);
  styleHeader(h);

  const rows = [
    ['Clientes contactados', 1, 1, null, 'Enfoque en SoyVago'],
    ['Propuestas enviadas', 1, 1, null, 'Propuesta a medida'],
    ['Cierres (licencias)', 1, 1, null, 'Acuerdo de ambas partes'],
    ['Ingresos (USD)', PRECIO_VENTA, PRECIO_VENTA, null, 'Precio fijo negociado'],
    ['Costos comerciales (USD)', 50, VENTA.costoCursor, null, 'Solo Cursor Pro; hosting gratis'],
    ['Ganancia neta (USD)', 750, VENTA.gananciaNeta, null, 'Superó proyección y meta $150'],
  ];

  rows.forEach((r, i) => {
    const excelRow = i + 4;
    const row = ws.addRow([
      r[0],
      r[1],
      r[2],
      { formula: `C${excelRow}-B${excelRow}` },
      r[4],
    ]);
    if (typeof r[1] === 'number' && r[0].includes('USD') || r[0].includes('Ganancia') || r[0].includes('Costos') || r[0].includes('Ingresos')) {
      money(row.getCell(2));
      money(row.getCell(3));
      money(row.getCell(4));
    }
  });

  // Fecha row
  ws.addRow(['Fecha de cierre', 'Semana 26 oct–2 nov', VENTA.fechaCorta, '—', 'Cierre miércoles 28 oct 2026']);

  ws.addRow([]);
  ws.addRow(['Narrativa de ajustes']);
  ws.getRow(12).font = { bold: true };
  ws.addRow([
    'Se fijó el precio en $800. Se excluyeron website y pasarela de pago tras los rechazos del cliente. Hosting en Firebase gratuito; si se necesita algo más robusto, se renegocia. Costo real $20 vs $50 proyectados → ganancia neta $780.',
  ]);
  ws.getRow(13).alignment = { wrapText: true };
  ws.getRow(13).height = 48;
}

function buildEscalamiento(wb) {
  const ws = wb.addWorksheet('Escalamiento');
  ws.getColumn(1).width = 44;
  ws.getColumn(2).width = 16;
  ws.getColumn(3).width = 44;

  ws.addRow([`Escenario de escalamiento — ${MARCA} / ${PRODUCTO}`]);
  ws.getRow(1).font = { bold: true, size: 14, color: { argb: 'FF1B5E3B' } };
  ws.addRow([]);

  const h = ws.addRow(['Concepto', 'Monto (USD)', 'Notas']);
  styleHeader(h);

  ws.addRow(['Licencia inicial SoyVago (cerrada)', PRECIO_VENTA, `Venta ${VENTA.fechaCorta}`]);
  money(ws.getCell('B4'));
  ws.addRow([
    'Mantenimiento / soporte mensual (opcional)',
    40,
    'Si el cliente lo solicita',
  ]);
  money(ws.getCell('B5'));
  ws.addRow([
    'Visión: versión multi-empresa',
    '—',
    'Sistema más robusto para tour operadoras en El Salvador',
  ]);
  ws.addRow([
    'Hosting futuro (si se requiere Blaze u otro)',
    'A cotizar',
    'Se negociará nuevamente con el cliente',
  ]);
}

await main();
