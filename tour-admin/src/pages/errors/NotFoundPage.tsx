import { Compass } from "lucide-react";
import { Link } from "react-router-dom";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

export function NotFoundPage() {
  useDocumentMeta({
    title: "Página no encontrada",
    description: "La dirección que buscás no existe en SoyVago.",
    shouldIndex: false,
  });

  return (
    <main className="flex min-h-screen items-center justify-center bg-surface p-4 text-content">
      <section className="w-full max-w-md space-y-4 rounded-xl border border-separator bg-card p-6 text-center shadow-sm">
        <Compass aria-hidden="true" className="mx-auto text-accent" size={48} strokeWidth={1.5} />
        <p className="text-sm font-semibold uppercase tracking-wide text-content-secondary">Error 404</p>
        <h1 className="font-heading text-2xl text-content">Página no encontrada</h1>
        <p className="text-sm text-content-secondary">
          Puede que la dirección esté mal escrita o que la página ya no exista. Si llegaste desde un enlace de inscripción,
          pedile uno nuevo a quien organiza el tour.
        </p>
        <Link
          className="inline-flex min-h-11 items-center justify-center rounded-md bg-brand px-4 text-sm font-semibold text-on-accent hover:bg-sidebar hover:text-on-sidebar focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent focus-visible:ring-offset-2 lg:min-h-10"
          to="/"
        >
          Ir al inicio
        </Link>
      </section>
    </main>
  );
}
