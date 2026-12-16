import type { DocumentMeta } from "@/utils/documentMeta";

const PANEL_META: Record<string, DocumentMeta> = {
  "/dashboard": { title: "Hoy", description: "Indicadores de tours, ingresos, gastos y ocupación." },
  "/vagos": { title: "Vagos", description: "Registro y búsqueda de viajeros." },
  "/guias": { title: "Guías", description: "Gestión de guías y su estado operativo." },
  "/transporte": { title: "Transporte", description: "Flota de vehículos y disponibilidad." },
  "/plantillas": { title: "Plantillas de tour", description: "Fichas maestras para crear tours reutilizables." },
  "/tours": { title: "Tours", description: "Programación de tours, inscripciones, pagos y compras." },
  "/calendario": { title: "Calendario", description: "Calendario de salidas programadas." },
  "/compras": { title: "Compras", description: "Registro de compras generales y por tour." },
  "/reportes": { title: "Reportes", description: "Reportes financieros y operativos." },
  "/administracion": { title: "Administración", description: "Usuarios, catálogos, auditoría y registros inactivos." },
  "/configuracion": { title: "Configuración", description: "Ajustes generales y respaldos del sistema." },
};

const PANEL_FALLBACK: DocumentMeta = { title: "Panel" };

export function getPanelRouteMeta(pathname: string): DocumentMeta {
  const meta = PANEL_META[pathname] ?? PANEL_FALLBACK;
  return { ...meta, shouldIndex: false };
}
