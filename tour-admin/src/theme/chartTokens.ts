import { useMemo, type CSSProperties } from "react";
import { readColorToken } from "./colorTokens";

export interface ChartPalette {
  grid: string;
  axisText: string;
  tooltipBorder: string;
  tooltipText: string;
  tooltipBackground: string;
  primary: string;
  secondary: string;
  caution: string;
  negative: string;
  muted: string;
  info: string;
  categorical: readonly string[];
}

export function readChartPalette(): ChartPalette {
  const primary = readColorToken("chart-teal");
  const secondary = readColorToken("signal-info");
  const caution = readColorToken("chart-gold");
  const negative = readColorToken("signal-danger");
  const muted = readColorToken("content-secondary");
  const info = readColorToken("signal-info");

  return {
    grid: readColorToken("separator"),
    axisText: muted,
    tooltipBorder: readColorToken("separator"),
    tooltipText: readColorToken("content"),
    tooltipBackground: readColorToken("card"),
    primary,
    secondary,
    caution,
    negative,
    muted,
    info,
    categorical: [primary, caution, info, secondary, negative, muted, readColorToken("signal-success")],
  };
}

/** Reading computed styles forces a style recalc, so the palette is resolved once per mounted chart. */
export function useChartPalette(): ChartPalette {
  return useMemo(() => readChartPalette(), []);
}

export function getCategoricalColor(palette: ChartPalette, index: number): string {
  return palette.categorical[index % palette.categorical.length];
}

const CHART_LABEL_SIZE_PX = 15;

export function buildAxisTick(palette: ChartPalette, fontSize = CHART_LABEL_SIZE_PX): { fontSize: number; fill: string } {
  return { fontSize, fill: palette.axisText };
}

export function buildTooltipContentStyle(palette: ChartPalette): CSSProperties {
  return {
    fontSize: CHART_LABEL_SIZE_PX,
    borderRadius: 8,
    border: `1px solid ${palette.tooltipBorder}`,
    color: palette.tooltipText,
    backgroundColor: palette.tooltipBackground,
  };
}

export function buildLegendWrapperStyle(palette: ChartPalette): CSSProperties {
  return { fontSize: CHART_LABEL_SIZE_PX, color: palette.axisText };
}

export function formatCompactCurrency(value: unknown): string {
  const amount = Number(value ?? 0);
  return amount >= 1000 ? `$${(amount / 1000).toFixed(1)}k` : `$${amount}`;
}
