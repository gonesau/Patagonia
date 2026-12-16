# Sistema de diseño: Patagonia Admin

Fuente de verdad para la interfaz de `tour-admin`. Si una pantalla necesita algo que no está aquí, se agrega primero a este documento y a los tokens, no como valor suelto en el componente.

## Marca

- Paleta de marca, solo estos cuatro hex: `#5ea59b`, `#92c7c7`, `#103f39`, `#0e3832`. No se adopta `marca.js`.
- Neutros de texto (fuera de la marca): negro `#000000` y blanco `#FFFFFF`, solo donde el contraste lo exige.
- Tipografías: pila del sistema (`-apple-system`, `system-ui`) en `font-heading` y `font-body`.
  - Cifras: `font-mono` usa la pila monoespaciada del sistema; el `body` aplica `tabular-nums`.

## Tokens de color

Definidos como canales RGB en `src/index.css` y expuestos en Tailwind con soporte de opacidad (`bg-accent/10`).

| Token | Uso |
| --- | --- |
| `surface` | Fondo de la app (`#92c7c7` en claro, `#0e3832` en oscuro) |
| `card`, `card-muted` | Tarjetas e inputs en blanco; filas alternas en `#92c7c7` |
| `content`, `content-secondary` | Texto principal negro (11.22:1 sobre menta, 21:1 sobre blanco); secundario `#103f39` (6.26:1 / 11.72:1) |
| `brand` | Relleno de la acción primaria (`#5ea59b`) |
| `accent`, `accent-hover` | Enlaces, foco y hover de texto. En claro `#103f39` / `#0e3832`; en oscuro `#92c7c7` / `#5ea59b` |
| `on-accent` | Texto sobre `brand`: negro (7.33:1). El blanco sobre `#5ea59b` queda en 2.86:1 |
| `secondary` | `#92c7c7` en claro |
| `separator` | Bordes y divisores |
| `signal-success` | Texto/ícono de éxito: `#0E4A2C` (5.51:1 sobre menta, 10.32:1 sobre blanco) |
| `signal-warning` | Texto/ícono de aviso: `#5C4810` (4.69:1 / 8.79:1) |
| `signal-danger` | Texto/ícono/botón de peligro: `#7A1F1A` (5.50:1 / 10.30:1); texto encima en `on-sidebar` |
| `signal-info` | Texto/ícono de info: `#163E6B` (5.80:1 / 10.85:1) |
| `signal-warning-fill` | Solo fondos de advertencia (`#C8A84B`); el texto va en `signal-warning` o negro |
| `sidebar`, `sidebar-hover`, `on-sidebar` | `#0e3832`, `#103f39` y texto blanco (12.88:1 / 11.72:1) |
| `chart-teal`, `chart-gold` | Series de gráficos con contraste mínimo 3:1 sobre `card` |

Reglas:

- Prohibido usar hex o familias de Tailwind (`slate-*`, `amber-*`, `red-*`, `bg-white`, etc.) en componentes. Única excepción: los scrims de modal (`bg-black/40`).
- Los alias heredados (`primary`, `neutral`, `textDark`, `border`, `danger`, `success`, `warning`, `dark-*`, `textLight`) ya no existen.
- Librerías que pintan en SVG o canvas (Recharts, FullCalendar) obtienen los colores con `readColorToken` (`src/theme/colorTokens.ts`) o con `useChartPalette` (`src/theme/chartTokens.ts`).
- Los estados de tour tienen un único mapeo en `src/theme/estadoTourStyles.ts`: programado en `signal-info`, en curso en `signal-success`, realizado en `content-secondary` y cancelado en `signal-danger`.
- Modo oscuro: variables en `:root` bajo `@media (prefers-color-scheme: dark)` para todo el documento. Fondo `#0e3832`, tarjeta `#103f39`, texto blanco y secundario `#92c7c7` (6.26:1). Alertas claras del bloque oscuro: éxito 5.77:1, aviso 6.63:1, peligro 4.83:1 e info 5.42:1 sobre la tarjeta. `on-accent` sigue en negro porque el relleno de marca sigue siendo `#5ea59b`.

## Gráficos

- Paleta categórica: `chart-teal`, `chart-gold`, `signal-info`, `signal-danger`, `content-secondary`, `signal-success` (la serie primaria no usa el relleno de botón).
- Sin animaciones (`isAnimationActive={false}`).
- Ejes, tooltip y leyenda con `buildAxisTick`, `buildTooltipContentStyle` y `buildLegendWrapperStyle`.
- Todo gráfico va dentro de `ChartCard`, que ofrece una alternativa en tabla.

## Componentes base (`src/components/ui`)

- `Button`: variantes `primary`, `secondary`, `tonal`, `ghost` y `danger`; tamaños `default`, `sm` e `icon`. Usa `type="button"` por defecto (los envíos deben declarar `type="submit"`). `className` se combina con `cn()` (`src/utils/cn.ts`, tailwind-merge). Primario: `bg-brand text-on-accent`. Danger: `bg-signal-danger text-on-sidebar`.
- `Badge`: tonos `success`, `warning`, `danger`, `info` y `neutral`.
- Campos: `FormField`, `Input`, `Select`, `Textarea`. No usar `<select>` ni `<textarea>` sueltos.
- Retroalimentación:
  - `notify` (`src/services/notify.ts`) para toasts.
  - `ConfirmDialog` para toda acción destructiva o irreversible.
  - `AlertMessage` para errores dentro de modales y páginas.
- Los modales muestran sus propios errores de servicio mediante `SubmitResult` (`src/types/submitResult.types.ts`).

## Escalas

- **Íconos (lucide-react):**
  - 14 px dentro de chips y badges.
  - 16 px en botones y tablas.
  - 18 px en navegación.
  - 20 px en avisos.
  - Trazo `1.8`.
  - Los decorativos llevan `aria-hidden="true"`; los botones de solo ícono, un `aria-label` con contexto.
- **Radios:**
  - `rounded-md` en campos y botones.
  - `rounded-lg` en tarjetas de datos.
  - `rounded-xl` en tarjetas de dashboard y modales.
  - `rounded-full` en chips y badges.
- **Áreas táctiles:** mínimo 44 px en móvil (`min-h-11`), 36–40 px desde `lg`.
- **Foco:** `focus-visible:ring-2 ring-accent ring-offset-2` en todo elemento interactivo.
- **Movimiento:** respetar `prefers-reduced-motion`; animaciones decorativas con `motion-safe:`.
