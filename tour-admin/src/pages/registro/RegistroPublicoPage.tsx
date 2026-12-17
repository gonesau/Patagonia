import { useEffect } from "react";
import { CalendarDays } from "lucide-react";
import { useParams } from "react-router-dom";
import { AlertMessage } from "@/components/ui/AlertMessage";
import { Button } from "@/components/ui/Button";
import { Spinner } from "@/components/ui/Spinner";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";
import type { DocumentMeta } from "@/utils/documentMeta";
import { PasoConfirmar } from "./components/PasoConfirmar";
import { PasoExito } from "./components/PasoExito";
import { PasoYaInscrito } from "./components/PasoYaInscrito";
import { PasoFormulario } from "./components/PasoFormulario";
import { PasoIdentidad } from "./components/PasoIdentidad";
import { RegistroStepper } from "./components/RegistroStepper";
import { useRegistroPublico, type PasoRegistro, type TourRegistroResumen } from "./hooks/useRegistroPublico";

const HITO_POR_PASO: Partial<Record<PasoRegistro, number>> = {
  identidad: 0,
  confirmar: 0,
  formulario: 1,
  exito: 2,
};

const CONTACTO_SOPORTE_EMAIL = "hola@soyvago.com";

function buildRegistroMeta(paso: PasoRegistro, tour: TourRegistroResumen): DocumentMeta {
  if (paso === "error") {
    return { title: "Enlace no disponible", shouldIndex: false };
  }
  if (!tour.nombre) {
    return { title: "Inscripción al tour", shouldIndex: false };
  }
  return {
    title: `Inscripción a ${tour.nombre}`,
    description: `Inscribite a ${tour.nombre}${tour.fecha ? ` del ${tour.fecha}` : ""} con SoyVago en pocos pasos.`,
    shouldIndex: false,
  };
}

function TourEncabezado({ tour }: { tour: TourRegistroResumen }) {
  return (
    <header className="space-y-1">
      <p className="text-xs font-semibold uppercase tracking-wide text-accent">Inscripción al tour</p>
      <h1 className="font-heading text-2xl leading-tight text-content">{tour.nombre}</h1>
      {tour.fecha ? (
        <p className="flex items-center gap-1.5 text-sm capitalize text-content-secondary">
          <CalendarDays aria-hidden="true" size={16} />
          {tour.fecha}
        </p>
      ) : null}
    </header>
  );
}

export function RegistroPublicoPage() {
  const { token = "" } = useParams();
  const registro = useRegistroPublico(token);
  const hitoActual = HITO_POR_PASO[registro.paso];
  useDocumentMeta(buildRegistroMeta(registro.paso, registro.tour));

  useEffect(() => {
    if (registro.paso === "cargando") {
      return;
    }
    const heading = document.querySelector<HTMLHeadingElement>("[data-registro-step-heading]");
    heading?.focus();
  }, [registro.paso]);

  const renderPaso = () => {
    switch (registro.paso) {
      case "identidad":
        return (
          <PasoIdentidad
            errores={registro.erroresIdentidad}
            identidad={registro.identidad}
            isSubmitting={registro.isSubmitting}
            onChange={registro.actualizarIdentidad}
            onStartNew={registro.abrirFormularioNuevo}
            onSubmit={() => void registro.buscarPerfil()}
          />
        );
      case "confirmar":
        return (
          <PasoConfirmar
            hasMissingFields={registro.camposFaltantes.length > 0}
            isSubmitting={registro.isSubmitting}
            onBack={registro.volverAIdentidad}
            onConfirm={registro.confirmarIdentidad}
            onReject={registro.abrirFormularioNuevo}
          />
        );
      case "formulario":
        return (
          <PasoFormulario
            camposVisibles={registro.camposVisibles}
            datos={registro.datos}
            errores={registro.errores}
            isCompletingProfile={registro.modoFormulario === "completar_perfil"}
            isSubmitting={registro.isSubmitting}
            onBack={registro.volverAIdentidad}
            onFieldBlur={registro.validarAlSalir}
            onFieldChange={registro.actualizarCampo}
            onSubmit={registro.enviarFormulario}
          />
        );
      case "exito":
        return <PasoExito opcionesPago={registro.opcionesPago} token={token} tour={registro.tour} />;
      case "ya_inscrito":
        return registro.opcionesPago ? (
          <PasoYaInscrito opcionesPago={registro.opcionesPago} token={token} tour={registro.tour} />
        ) : null;
      default:
        return null;
    }
  };

  if (registro.paso === "cargando") {
    return (
      <main className="theme-adaptive flex min-h-screen items-center justify-center bg-surface px-4 text-content">
        <Spinner label="Abriendo tu enlace de inscripción..." />
      </main>
    );
  }

  if (registro.paso === "error") {
    return (
      <main className="theme-adaptive min-h-screen bg-surface px-4 py-10 text-content">
        <section className="mx-auto w-full max-w-lg space-y-3 rounded-xl border border-separator bg-card p-6 shadow-sm">
          <h1 className="font-heading text-xl text-content" data-registro-step-heading tabIndex={-1}>
            Este enlace no está disponible
          </h1>
          <AlertMessage message={registro.mensajeError ?? "No pudimos abrir el enlace."} type="error" />
          <p className="text-sm text-content-secondary">
            Puede que el enlace haya vencido o ya no tenga cupos. Pedile a quien organiza el tour un enlace nuevo.
          </p>
          <Button
            className="w-full"
            type="button"
            variant="secondary"
            onClick={() => {
              window.location.href = `mailto:${CONTACTO_SOPORTE_EMAIL}?subject=${encodeURIComponent("Ayuda con enlace de inscripción SoyVago")}`;
            }}
          >
            Contactar a SoyVago
          </Button>
        </section>
      </main>
    );
  }

  return (
    <main className="theme-adaptive min-h-screen bg-surface px-4 py-6 text-content sm:py-10">
      <section className="mx-auto w-full max-w-lg space-y-6 rounded-xl border border-separator bg-card p-5 shadow-sm sm:p-6">
        <TourEncabezado tour={registro.tour} />
        {hitoActual !== undefined ? <RegistroStepper hitoActual={hitoActual} /> : null}
        {registro.mensajeError ? <AlertMessage message={registro.mensajeError} type="error" /> : null}
        {renderPaso()}
      </section>
      <p className="mx-auto mt-4 max-w-lg text-center text-xs text-content-secondary">
        Tus datos solo se usan para organizar el tour y contactarte.
      </p>
    </main>
  );
}
