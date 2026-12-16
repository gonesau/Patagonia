import { Navigate } from "react-router-dom";
import { AlertCircle, ArrowRight } from "lucide-react";
import { RouteProfile } from "@/components/brand/RouteProfile";
import { Spinner } from "@/components/ui/Spinner";
import { useAuth } from "@/hooks/useAuth";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

function LoginBrandPanel() {
  return (
    <div className="relative hidden w-1/2 items-center justify-center bg-sidebar lg:flex">
      <div className="relative z-10 max-w-lg p-12 text-on-sidebar">
        <RouteProfile className="mb-8 h-10 w-56 text-on-sidebar" />
        <p className="font-heading text-3xl leading-tight">Patagonia</p>
        <p className="mt-4 text-lg text-on-sidebar/90">Quién sale, quién guía, quién pagó.</p>
      </div>
    </div>
  );
}

function LoginNotice({ message, tone }: { message: string; tone: "warning" | "danger" }) {
  const toneClassName =
    tone === "danger"
      ? "border-signal-danger/20 bg-signal-danger/10 text-signal-danger"
      : "border-signal-warning-fill/40 bg-signal-warning-fill/15 text-signal-warning";

  return (
    <div className={`flex items-start gap-3 rounded-xl border p-4 text-sm ${toneClassName}`} role={tone === "danger" ? "alert" : "status"}>
      <AlertCircle aria-hidden="true" className="mt-0.5 shrink-0" size={20} />
      <p>{message}</p>
    </div>
  );
}

export function LoginPage() {
  const { authStatus, isSigningIn, errorMessage, isEmbeddedBrowser, signInWithGoogle } = useAuth();
  const isSessionLoading = authStatus === "loading";
  const isBusy = isSessionLoading || isSigningIn;
  useDocumentMeta({ title: "Iniciar sesión", description: "Acceso al panel de administración de SoyVago.", shouldIndex: false });

  if (authStatus === "authenticated") {
    return <Navigate to="/" replace />;
  }

  return (
    <div className="flex min-h-screen bg-surface font-body text-content">
      <LoginBrandPanel />

      <main className="relative flex w-full flex-col items-center justify-center p-8 lg:w-1/2">
        <div className="w-full max-w-[400px] space-y-8">
          <div className="space-y-2 text-center lg:text-left">
            <RouteProfile className="mx-auto mb-4 h-8 w-40 text-content lg:hidden" />
            <h1 className="font-heading text-3xl font-bold tracking-tight">Inicio de sesión</h1>
            <p className="text-content-secondary">Ingresá para continuar a Patagonia Admin</p>
          </div>

          {isEmbeddedBrowser ? (
            <LoginNotice message="Navegador integrado detectado. Recomendamos usar Safari o Chrome." tone="warning" />
          ) : null}
          {errorMessage ? <LoginNotice message={errorMessage} tone="danger" /> : null}

          <button
            aria-busy={isBusy || undefined}
            className="group relative flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-brand text-base font-semibold text-on-accent transition duration-200 hover:bg-sidebar hover:text-on-sidebar hover:shadow-soft focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 focus-visible:ring-offset-surface disabled:opacity-70"
            disabled={isBusy}
            onClick={() => void signInWithGoogle()}
            type="button"
          >
            {isSessionLoading ? (
              <>
                <Spinner size={20} />
                <span>Revisando la sesión...</span>
              </>
            ) : null}
            {isSigningIn ? (
              <>
                <Spinner size={20} />
                <span>Conectando con Google...</span>
              </>
            ) : null}
            {!isBusy ? (
              <>
                <span>Iniciar sesión con Google</span>
                <ArrowRight aria-hidden="true" size={20} />
              </>
            ) : null}
          </button>
        </div>
      </main>
    </div>
  );
}
