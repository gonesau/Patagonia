import { useState } from "react";
import { Link } from "react-router-dom";
import { Card } from "@/components/ui/Card";
import { Table } from "@/components/ui/Table";
import { PageHeader } from "@/components/layout/PageHeader";
import type { DashboardMetrics, PeriodFilter } from "@/services/dashboardService";
import { toServiceErrorMessage } from "@/services/serviceErrors";
import { useAuth } from "@/hooks/useAuth";
import { useDashboardQuery } from "@/hooks/queries/useDashboardQuery";
import { AlertTriangle, CalendarDays, HandCoins, Route, TrendingUp, Users } from "lucide-react";

// Layout helpers
import { FilterBar } from "./components/FilterBar";
import { KpiCard } from "./components/KpiCard";
import { ChartCard } from "./components/ChartCard";

// Charts
import { IngresosAreaChart } from "./components/IngresosAreaChart";
import { EstadosDonutChart } from "./components/EstadosDonutChart";
import { OcupacionBarChart } from "./components/OcupacionBarChart";
import { PagosEstadoDonut } from "./components/PagosEstadoDonut";
import { DificultadBarChart } from "./components/DificultadBarChart";
import { IngresosGastosChart } from "./components/IngresosGastosChart";
import { NuevosVagosChart } from "./components/NuevosVagosChart";
import { ToursPorGuiaChart } from "./components/ToursPorGuiaChart";
import { MetodoPagoDonut } from "./components/MetodoPagoDonut";
import { ToursEstadoMesChart } from "./components/ToursEstadoMesChart";

// ─── Skeleton ─────────────────────────────────────────────────────────────────

function SkeletonBlock({ h = "h-48" }: { h?: string }) {
  return <div className={`animate-pulse rounded-xl bg-separator/50 ${h}`} />;
}

// ─── Component ────────────────────────────────────────────────────────────────

const EMPTY_METRICS: DashboardMetrics = {
  toursProximos30Dias: 0,
  vagosActivos: null,
  ingresosMes: 0,
  toursAnioRealizados: 0,
  hasRestrictedMetrics: false,
  upcomingTours: [],
  alerts: [],
  charts: {
    ingresosMensuales: [],
    toursPorEstado: [],
    ocupacionTours: [],
    estadosPago: [],
    toursPorDificultad: [],
    ingresosVsGastos: [],
    nuevosVagosMensuales: null,
    toursPorGuia: null,
    metodosPago: [],
    toursEstadoPorMes: [],
  },
};

export function DashboardPage() {
  const { profile, roleDefinition } = useAuth();
  const [period, setPeriod] = useState<PeriodFilter>("year");
  const dashboardQuery = useDashboardQuery(profile, period, roleDefinition);
  const metrics: DashboardMetrics = dashboardQuery.data ?? EMPTY_METRICS;
  const loading = dashboardQuery.isLoading || (dashboardQuery.isFetching && !dashboardQuery.data);
  const errorMessage = dashboardQuery.error ? toServiceErrorMessage(dashboardQuery.error) : null;

  return (
    <>
      <PageHeader
        title="Hoy"
        description="Tours, ingresos, guías y vagos."
      />

      {/* ── Alertas ──────────────────────────────────────────────────────── */}
      {errorMessage ? <p className="mb-4 text-sm text-signal-danger">{errorMessage}</p> : null}
      {metrics.hasRestrictedMetrics ? (
        <p className="mb-4 text-sm text-content-secondary">
          Algunas métricas requieren permisos de administrador y no están disponibles para esta sesión.
        </p>
      ) : null}

      {metrics.alerts.length > 0 ? (
        <div className="mb-5 space-y-2">
          {metrics.alerts.map((alert) => {
            const isCritico = alert.nivel === "critico";
            return (
              <div
                key={alert.id}
                role="status"
                className={`flex gap-3 rounded-lg border p-3 text-sm ${
                  isCritico
                    ? "border-signal-danger/40 bg-signal-danger/10 text-content"
                    : "border-signal-warning-fill/50 bg-signal-warning-fill/15 text-content"
                }`}
              >
                <AlertTriangle
                  aria-hidden="true"
                  size={18}
                  strokeWidth={1.8}
                  className={isCritico ? "shrink-0 text-signal-danger" : "shrink-0 text-signal-warning"}
                />
                <div>
                  <p className={`text-xs font-semibold uppercase tracking-wide ${isCritico ? "text-signal-danger" : "text-signal-warning"}`}>
                    {isCritico ? "Crítico" : "Aviso"}
                  </p>
                  <p className="font-medium">{alert.titulo}</p>
                  <p className="text-content-secondary">{alert.detalle}</p>
                </div>
              </div>
            );
          })}
        </div>
      ) : null}

      <div className="mb-10 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          icon={<CalendarDays size={16} strokeWidth={1.8} />}
          label="Tours próximos (30 días)"
          value={loading ? "…" : metrics.toursProximos30Dias}
        />
        <KpiCard
          icon={<HandCoins size={16} strokeWidth={1.8} />}
          label="Ingresos del mes"
          value={loading ? "…" : `$${metrics.ingresosMes.toFixed(2)}`}
        />
        <KpiCard
          icon={<Users size={16} strokeWidth={1.8} />}
          label="Vagos activos"
          value={loading ? "…" : metrics.vagosActivos === null ? "Sin acceso" : metrics.vagosActivos}
        />
        <KpiCard
          icon={<Route size={16} strokeWidth={1.8} />}
          label="Tours realizados este año"
          value={loading ? "…" : metrics.toursAnioRealizados}
        />
      </div>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-t border-separator pt-6">
        <p className="text-xs text-content-secondary">Los gráficos reflejan el período seleccionado. Los indicadores de arriba tienen su propia ventana.</p>
        <FilterBar value={period} onChange={setPeriod} />
      </div>

      {/* ── Ingresos mensuales — ancho completo ──────────────────────────── */}
      {loading ? (
        <SkeletonBlock h="h-64 mb-6" />
      ) : (
        <ChartCard
          title="Ingresos mensuales"
          className="mb-6"
          table={{
            headers: ["Mes", "Ingresos"],
            rows: metrics.charts.ingresosMensuales.map((item) => ({
              key: item.mes,
              cells: [item.mes, `$${item.valor.toFixed(2)}`],
            })),
          }}
        >
          <IngresosAreaChart data={metrics.charts.ingresosMensuales} />
        </ChartCard>
      )}

      {/* ── Fila 2: Estado de tours + Ocupación ──────────────────────────── */}
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          <>
            <SkeletonBlock />
            <SkeletonBlock />
          </>
        ) : (
          <>
            <ChartCard
              title="Distribución por estado"
              table={{
                headers: ["Estado", "Cantidad"],
                rows: metrics.charts.toursPorEstado.map((item) => ({
                  key: item.nombre,
                  cells: [item.nombre, item.valor],
                })),
              }}
            >
              <EstadosDonutChart data={metrics.charts.toursPorEstado} />
            </ChartCard>
            <ChartCard
              title="Tasa de ocupación — tours próximos"
              table={{
                headers: ["Tour", "Ocupación"],
                rows: metrics.charts.ocupacionTours.map((item) => ({
                  key: item.nombre,
                  cells: [item.nombre, `${item.porcentaje}%`],
                })),
              }}
            >
              <OcupacionBarChart data={metrics.charts.ocupacionTours} />
            </ChartCard>
          </>
        )}
      </div>

      {/* ── Fila 3: Estado de pagos + Ingresos vs Gastos ─────────────────── */}
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          <>
            <SkeletonBlock />
            <SkeletonBlock />
          </>
        ) : (
          <>
            <ChartCard
              title="Estado de pagos"
              table={{
                headers: ["Estado", "Cantidad"],
                rows: metrics.charts.estadosPago.map((item) => ({
                  key: item.nombre,
                  cells: [item.nombre, item.valor],
                })),
              }}
            >
              <PagosEstadoDonut data={metrics.charts.estadosPago} />
            </ChartCard>
            <ChartCard
              title="Ingresos vs. Gastos operativos"
              table={{
                headers: ["Mes", "Ingresos", "Gastos"],
                rows: metrics.charts.ingresosVsGastos.map((item) => ({
                  key: item.mes,
                  cells: [item.mes, `$${item.ingresos.toFixed(2)}`, `$${item.gastos.toFixed(2)}`],
                })),
              }}
            >
              <IngresosGastosChart data={metrics.charts.ingresosVsGastos} />
            </ChartCard>
          </>
        )}
      </div>

      {/* ── Fila 4: Dificultad + Método de pago ──────────────────────────── */}
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          <>
            <SkeletonBlock />
            <SkeletonBlock />
          </>
        ) : (
          <>
            <ChartCard
              title="Tours por dificultad"
              table={{
                headers: ["Dificultad", "Tours"],
                rows: metrics.charts.toursPorDificultad.map((item) => ({
                  key: item.nombre,
                  cells: [item.nombre, item.valor],
                })),
              }}
            >
              <DificultadBarChart data={metrics.charts.toursPorDificultad} />
            </ChartCard>
            <ChartCard
              title="Método de pago más usado"
              table={{
                headers: ["Método", "Cantidad"],
                rows: metrics.charts.metodosPago.map((item) => ({
                  key: item.nombre,
                  cells: [item.nombre, item.valor],
                })),
              }}
            >
              <MetodoPagoDonut data={metrics.charts.metodosPago} />
            </ChartCard>
          </>
        )}
      </div>

      {/* ── Fila 5: Nuevos vagos + Tours por guía ───────────────────────── */}
      <div className="mb-6 grid gap-4 md:grid-cols-2">
        {loading ? (
          <>
            <SkeletonBlock />
            <SkeletonBlock />
          </>
        ) : (
          <>
            <ChartCard
              title="Nuevos vagos por mes"
              table={
                metrics.charts.nuevosVagosMensuales
                  ? {
                      headers: ["Mes", "Nuevos vagos"],
                      rows: metrics.charts.nuevosVagosMensuales.map((item) => ({
                        key: item.mes,
                        cells: [item.mes, item.valor],
                      })),
                    }
                  : undefined
              }
            >
              <NuevosVagosChart data={metrics.charts.nuevosVagosMensuales} />
            </ChartCard>
            <ChartCard
              title="Carga de tours por guía"
              table={
                metrics.charts.toursPorGuia
                  ? {
                      headers: ["Guía", "Tours"],
                      rows: metrics.charts.toursPorGuia.map((item) => ({
                        key: item.nombre,
                        cells: [item.nombre, item.tours],
                      })),
                    }
                  : undefined
              }
            >
              <ToursPorGuiaChart data={metrics.charts.toursPorGuia} />
            </ChartCard>
          </>
        )}
      </div>

      {/* ── Tours realizados vs cancelados — ancho completo ───────────────── */}
      {loading ? (
        <SkeletonBlock h="h-64 mb-6" />
      ) : (
        <ChartCard
          title="Tours realizados vs. cancelados por mes"
          className="mb-6"
          table={{
            headers: ["Mes", "Realizados", "Cancelados"],
            rows: metrics.charts.toursEstadoPorMes.map((item) => ({
              key: item.mes,
              cells: [item.mes, item.realizados, item.cancelados],
            })),
          }}
        >
          <ToursEstadoMesChart data={metrics.charts.toursEstadoPorMes} />
        </ChartCard>
      )}

      {/* ── Tabla próximos tours ─────────────────────────────────────────── */}
      {!loading && metrics.upcomingTours.length > 0 ? (
        <Card>
          <div className="mb-1 flex items-center gap-2 text-content-secondary">
            <TrendingUp aria-hidden="true" size={16} strokeWidth={1.8} />
            <h2 className="font-heading text-sm font-semibold uppercase tracking-wide">Próximos tours (30 días)</h2>
          </div>
          <p className="mb-4 text-xs text-content-secondary">Cupos y estado de cada tour que inicia en los próximos 30 días.</p>
          <Table
            emptyMessage="No hay tours programados en los próximos 30 días."
            headers={["Tour", "Fecha inicio", "Estado", "Cupos", "Ocupación", ""]}
            rows={metrics.upcomingTours.map((row) => {
              const pct = row.cupoMaximo > 0 ? Math.round((row.inscritosActivos / row.cupoMaximo) * 100) : 0;
              const pctColor = pct >= 90 ? "text-signal-danger" : pct >= 70 ? "text-signal-warning" : "text-accent";
              return {
                key: row.id,
                cells: [
                  row.nombre,
                  <span key={`fecha-${row.id}`} className="font-mono text-xs">
                    {row.fechaInicio.toLocaleString("es-SV")}
                  </span>,
                  row.estado,
                  `${row.inscritosActivos} / ${row.cupoMaximo}`,
                  <span key={`pct-${row.id}`} className={`font-mono text-xs font-semibold ${pctColor}`}>
                    {pct}%
                  </span>,
                  <Link
                    key={`link-${row.id}`}
                    className="text-accent underline hover:no-underline"
                    to={`/tours?tour=${row.id}`}
                  >
                    Ver
                  </Link>,
                ],
              };
            })}
          />
        </Card>
      ) : null}
    </>
  );
}
