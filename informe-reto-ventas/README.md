# Informe Reto Ventas — Irkana / Sistema Patagonia × SoyVago

Documento final de entrega del Reto “Comercialización de Nuevos Productos”.

## Identidad

- **Marca:** Irkana (equipo desarrollador)
- **Producto:** Sistema Patagonia
- **Cliente:** SoyVago — venta cerrada el 28 de octubre de 2026 por USD $800
- **Canal:** venta directa y WhatsApp
- **Ganancia neta:** $780 (costo: Cursor Pro $20; hosting Firebase $0)

## Regenerar archivos

```bash
cd informe-reto-ventas
npm install
npm run build
```

- `npm run dashboard` → `dashboard/Proyecciones_SoyVago.xlsx`
- `npm run informe` → `Informe_Reto_Ventas_SoyVago.docx`
- `npm run anexos` → contrato, propuesta y recibo en `anexos/`

## Antes de subir a la plataforma

Pegar en los recuadros del Word:

1. Anexo E — Comprobante de transferencia
2. Anexo F — Acuerdo firmado
3. Anexo G — Factura Cursor Pro
4. Anexo H — Logo Irkana y capturas del sistema

## Estructura

```
informe-reto-ventas/
├── Informe_Reto_Ventas_SoyVago.docx
├── dashboard/Proyecciones_SoyVago.xlsx
├── anexos/
│   ├── Contrato_Licencia_Patagonia.docx
│   ├── Propuesta_Comercial_Patagonia.docx
│   └── Recibo_Venta_Patagonia.docx
├── marca.js
├── generarInforme.mjs
├── generarDashboard.mjs
└── generarAnexos.mjs
```
