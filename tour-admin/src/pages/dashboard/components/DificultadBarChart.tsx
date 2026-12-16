import { Bar, BarChart, CartesianGrid, Cell, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import type { DistributionItem } from "@/services/dashboardService";
import { buildAxisTick, buildTooltipContentStyle, useChartPalette, type ChartPalette } from "@/theme/chartTokens";

interface Props {
  data: DistributionItem[];
}

const DIFICULTAD_ORDER = ["Fácil", "Moderado", "Difícil", "Extremo"] as const;

function getDificultadColor(palette: ChartPalette, dificultad: string): string {
  const colorByDificultad: Record<string, string> = {
    Fácil: palette.secondary,
    Moderado: palette.primary,
    Difícil: palette.caution,
    Extremo: palette.negative,
  };
  return colorByDificultad[dificultad] ?? palette.primary;
}

export function DificultadBarChart({ data }: Props) {
  const palette = useChartPalette();
  if (data.length === 0) {
    return <p className="py-8 text-center text-sm text-content-secondary">Sin datos en el período</p>;
  }
  return (
    <div className="space-y-3">
      <ul className="flex flex-wrap gap-x-4 gap-y-1" aria-label="Leyenda de dificultad">
        {DIFICULTAD_ORDER.map((label) => (
          <li key={label} className="flex items-center gap-1.5 text-xs text-content-secondary">
            <span
              aria-hidden="true"
              className="inline-block size-2.5 rounded-sm"
              style={{ backgroundColor: getDificultadColor(palette, label) }}
            />
            {label}
          </li>
        ))}
      </ul>
      <ResponsiveContainer width="100%" height={200}>
        <BarChart data={data} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
          <CartesianGrid strokeDasharray="3 3" stroke={palette.grid} vertical={false} />
          <XAxis dataKey="nombre" tick={buildAxisTick(palette)} axisLine={false} tickLine={false} />
          <YAxis tick={buildAxisTick(palette)} axisLine={false} tickLine={false} allowDecimals={false} width={40} />
          <Tooltip contentStyle={buildTooltipContentStyle(palette)} formatter={(v) => [Number(v ?? 0), "Tours"]} />
          <Bar dataKey="valor" isAnimationActive={false} radius={[4, 4, 0, 0]} maxBarSize={48}>
            {data.map((entry) => (
              <Cell key={entry.nombre} fill={getDificultadColor(palette, entry.nombre)} />
            ))}
          </Bar>
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
}
