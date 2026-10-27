/**
 * Identidad Irkana (marca) y Patagonia (producto) — Reto Ventas.
 */

export const MARCA = 'Irkana';
export const PRODUCTO = 'Patagonia';

export const INTEGRANTES = [
  { nombre: 'Durán Chamul Andrea Saraí', carne: 'DC100223' },
  { nombre: 'Fuentes González Omar Esaú', carne: 'FG100222' },
  { nombre: 'Ordoñez Cerritos Fabio Alejandro', carne: 'OC100122' },
  { nombre: 'Vargas Blanco José Rodolfo', carne: 'VB100222' },
];

export const UNIVERSIDAD = {
  nombre: 'Universidad Francisco Gavidia',
  facultad: 'Facultad de Ingeniería y Sistemas',
  materia: 'COMERCIALIZACION DE NUEVOS PRODUCTOS',
  docente: 'MELISSA ALEJANDRA MENJIVAR GUTIERREZ',
};

export const VENTA = {
  cliente: 'SoyVago',
  ceo: 'Eduardo Rodríguez',
  precio: 800,
  fecha: '28 de octubre de 2026',
  fechaCorta: '28/10/2026',
  canal: 'Venta directa y WhatsApp',
  estado: 'Cerrada',
  costoCursor: 20,
  costoHosting: 0,
  gananciaNeta: 780,
  metaReto: 150,
};

export const IDENTIDAD = {
  marca: MARCA,
  producto: PRODUCTO,
  eslogan: 'La operación del tour, en un solo panel',
  justificacionMarca:
    'Irkana es la marca del equipo desarrollador. El nombre es original, corto y distintivo; identifica a quienes crean y comercializan el software, sin confundirse con el nombre del producto ni con marcas registradas ajenas.',
  justificacionProducto:
    'Patagonia es el nombre del sistema administrativo para tour operadoras. Representa el territorio de aventura y rutas que gestiona el producto: tours, vagos, guías y logística en un solo panel. Es el nombre del software entregado a SoyVago.',
  tipografiaTitulos: 'Montserrat (sans-serif geométrica, peso 700)',
  tipografiaCuerpo: 'Source Sans 3 (sans-serif legible, peso 400/600)',
  conceptoLogo:
    'Isotipo Irkana: marca tipográfica limpia con un acento geométrico que sugiere una ruta o punto de encuentro. Wordmark “Irkana” en Montserrat Bold. El producto Patagonia se identifica en pantallas y documentos con el nombre del sistema junto al logo de Irkana. Diseños originales del equipo, sin personajes ni logos ajenos.',
  paleta: [
    { nombre: 'Verde sendero', hex: '#1B5E3B', uso: 'Primario / botones / encabezados' },
    { nombre: 'Tierra volcánica', hex: '#2C1810', uso: 'Texto principal' },
    { nombre: 'Niebla', hex: '#F4F7F5', uso: 'Fondos de pantalla' },
    { nombre: 'Ámbar alerta', hex: '#D97706', uso: 'Pagos parciales / avisos' },
    { nombre: 'Blanco', hex: '#FFFFFF', uso: 'Superficies / contraste' },
  ],
  empaqueDigital: [
    'Pantalla de inicio de sesión con marca Irkana y producto Patagonia',
    'One-pager PDF de producto (ficha comercial)',
    'Manual de usuario resumido (PDF)',
    'Kit de entrega: credenciales admin, capacitación y acuerdo de licencia',
    'Capturas del dashboard, módulos de vagos, tours y reportes',
  ],
};
