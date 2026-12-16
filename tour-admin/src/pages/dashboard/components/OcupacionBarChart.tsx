import { Link } from "react-router-dom";
import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { useIsMobile } from "@/hooks/useBreakpoint";
import type { OcupacionItem } from "@/services/dashboardService";
import { buildAxisTick, buildTooltipContentStyle, useChartPalette, type ChartPalette } from "@/theme/chartTokens";

interface Props {
  data: OcupacionItem[];
}

const HIGH_OCCUPANCY_PERCENT = 90;
const MEDIUM_OCCUPANCY_PERCENT = 70;

function getOcupacionColor(palette: ChartPalette, percent: number): string {
  if (percent >= HIGH_OCCUPANCY_PERCENT) return palette.negative;
  if (percent >= MEDIUM_OCCUPANCY_PERCENT) return palette.caution;
  return palette.primary;
}

function LegendSwatch({ color, label }: { color: string; label: string }) {
  return (
    <li className="flex items-center gap-1.5 text-xs text-content-secondary">
      <span aria-hidden="true" className="inline-block size-2.5 rounded-sm" style={{ backgroundColor: color }} />
      {label}
    </li>
  );
}

export function OcupacionBarChart({ data }: Props) {
  const isMobile = useIsMobile();
  const palette = useChartPalette();
  if (data.length === 0) {
    return (
      <p className="py-8 text-center text-sm text-content-secondary">
        No hay tours próximos.{" "}
        <Link className="font-semibold text-accent underline-offset-2 hover:underline" to="/calendario">
          Ver el calendario
        </Link>
      </p>
    );
  }
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Leyenda de ocupación">
        <LegendSwatch color={palette.primary} label="Menos de 70%" />
        <LegendSwatch color={palette.caution} label="70% a 89%" />
        <LegendSwatch color={palette.negative} label="90% o más" />
      </ul>
      <ResponsiveContainer width="100%" height={Math.max(160, data.length * 36)}>
        <BarChart data={data} layout="vertical" margin={{ top: 0, right: 12, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} horizontal={false} />
          <XAxis
            type="number"
            domain={[0, 100]}
            tick={buildAxisTick(palette)}
            axisLine={false}
            tickLine={false}
            tickFormatter={(v: number) => `${v}%`}
          />
          <YAxis
            type="category"
            dataKey="nombre"
            tick={buildAxisTick(palette)}
            axisLine={false}
            tickLine={false}
            width={isMobile ? 72 : 110}
          />
          <Tooltip contentStyle={buildTooltipContentStyle(palette)} formatter={(v) => [`${Number(v ?? 0)}%`, "Ocupación"]} />
          <Bar dataKey="porcentaje" isAnimationActive={false} radius={[0, 4, 4, 0]} maxBarSize={20}>
            {data.map((entry) => (
              <Cell key={entry.nombre} fill={getOcupacionColor(palette, entry.porcentaje)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
