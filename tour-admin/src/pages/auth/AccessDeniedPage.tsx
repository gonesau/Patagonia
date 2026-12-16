import { Link } from "react-router-dom";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

export function AccessDeniedPage() {
  useDocumentMeta({ title: "Acceso denegado", shouldIndex: false });

  return (
    <div className="flex min-h-screen items-center justify-center bg-surface p-4">
      <article className="max-w-lg rounded-lg border border-signal-danger/40 bg-card p-6">
        <h1 className="font-heading text-2xl text-content">Acceso denegado</h1>
        <p className="mt-2 text-sm text-content-secondary">
          Tu cuenta no tiene permisos o se encuentra inactiva. Contacta a un administrador.
        </p>
        <Link to="/login" className="mt-4 inline-block text-accent hover:underline">
          Regresar al login
        </Link>
      </article>
    </div>
  );
}
