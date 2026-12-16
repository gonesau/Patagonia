import { Check } from "lucide-react";

const HITOS = ["Identificarte", "Tus datos", "Listo"] as const;

interface RegistroStepperProps {
  /** Índice del hito actual, de 0 a 2. */
  hitoActual: number;
}

function hitoClasses(isCompleted: boolean, isCurrent: boolean): string {
  if (isCompleted) {
    return "border-brand bg-brand text-on-accent";
  }
  if (isCurrent) {
    return "border-accent bg-card text-accent ring-4 ring-accent/15";
  }
  return "border-separator bg-card text-content-secondary";
}

export function RegistroStepper({ hitoActual }: RegistroStepperProps) {
  const progreso = (hitoActual / (HITOS.length - 1)) * 100;
  const pasoVisible = Math.min(hitoActual + 1, HITOS.length);

  return (
    <nav aria-label="Progreso de la inscripción" className="relative space-y-3">
      <p className="text-xs font-medium text-content-secondary">
        Paso {pasoVisible} de {HITOS.length}
      </p>
      <div className="relative">
        <div aria-hidden="true" className="absolute left-4 right-4 top-4 h-0.5 rounded-full bg-separator">
          <div className="h-full rounded-full bg-accent transition-[width] duration-500 ease-out" style={{ width: `${progreso}%` }} />
        </div>
        <ol className="relative flex justify-between">
          {HITOS.map((hito, index) => {
            const isCompleted = index < hitoActual;
            const isCurrent = index === hitoActual;
            return (
              <li
                aria-current={isCurrent ? "step" : undefined}
                className="flex w-20 flex-col items-center gap-1.5 text-center first:items-start first:text-left last:items-end last:text-right"
                key={hito}
              >
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full border-2 text-sm font-semibold transition-colors ${hitoClasses(isCompleted, isCurrent)}`}
                >
                  {isCompleted ? <Check aria-hidden="true" size={16} strokeWidth={3} /> : index + 1}
                </span>
                <span className={`text-xs ${isCurrent ? "font-semibold text-content" : "text-content-secondary"}`}>
                  {hito}
                  {isCompleted ? <span className="sr-only"> (completado)</span> : null}
                </span>
              </li>
            );
          })}
        </ol>
      </div>
    </nav>
  );
}
