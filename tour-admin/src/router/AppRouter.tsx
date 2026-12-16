import { lazy, Suspense } from "react";
import { RouterProvider, createBrowserRouter } from "react-router-dom";
import { Layout } from "@/components/layout/Layout";
import { LoginPage } from "@/pages/auth/LoginPage";
import { AccessDeniedPage } from "@/pages/auth/AccessDeniedPage";
import { NotFoundPage } from "@/pages/errors/NotFoundPage";
import { RouteErrorFallback } from "@/components/errors/RouteErrorFallback";
import { Spinner } from "@/components/ui/Spinner";
import { HomeRedirect, ProtectedRoute } from "./routeGuards";

const RegistroPublicoPage = lazy(() =>
  import("@/pages/registro/RegistroPublicoPage").then((m) => ({ default: m.RegistroPublicoPage })),
);
const DashboardPage = lazy(() =>
  import("@/pages/dashboard/DashboardPage").then((m) => ({ default: m.DashboardPage })),
);
const VagosPage = lazy(() =>
  import("@/pages/vagos/VagosPage").then((m) => ({ default: m.VagosPage })),
);
const GuiasPage = lazy(() =>
  import("@/pages/guias/GuiasPage").then((m) => ({ default: m.GuiasPage })),
);
const TransportePage = lazy(() =>
  import("@/pages/transporte/TransportePage").then((m) => ({ default: m.TransportePage })),
);
const PlantillasPage = lazy(() =>
  import("@/pages/plantillas/PlantillasPage").then((m) => ({ default: m.PlantillasPage })),
);
const ToursPage = lazy(() =>
  import("@/pages/tours/ToursPage").then((m) => ({ default: m.ToursPage })),
);
const CalendarioPage = lazy(() =>
  import("@/pages/calendario/CalendarioPage").then((m) => ({ default: m.CalendarioPage })),
);
const ReportesPage = lazy(() =>
  import("@/pages/reportes/ReportesPage").then((m) => ({ default: m.ReportesPage })),
);
const ComprasPage = lazy(() =>
  import("@/pages/compras/ComprasPage").then((m) => ({ default: m.ComprasPage })),
);
const ConfiguracionPage = lazy(() =>
  import("@/pages/configuracion/ConfiguracionPage").then((m) => ({ default: m.ConfiguracionPage })),
);
const AdministracionPage = lazy(() =>
  import("@/pages/administracion/AdministracionPage").then((m) => ({
    default: m.AdministracionPage,
  })),
);
const RolesPage = lazy(() =>
  import("@/pages/roles/RolesPage").then((m) => ({ default: m.RolesPage })),
);

const router = createBrowserRouter([
  { path: "/login", element: <LoginPage />, errorElement: <RouteErrorFallback /> },
  { path: "/acceso-denegado", element: <AccessDeniedPage />, errorElement: <RouteErrorFallback /> },
  {
    path: "/registro/:token",
    element: (
      <Suspense
        fallback={
          <main className="theme-adaptive flex min-h-screen items-center justify-center bg-surface px-4 text-content">
            <Spinner label="Abriendo tu enlace de inscripción..." />
          </main>
        }
      >
        <RegistroPublicoPage />
      </Suspense>
    ),
    errorElement: <RouteErrorFallback />,
  },
  {
    element: <ProtectedRoute />,
    errorElement: <RouteErrorFallback />,
    children: [
      {
        element: <Layout />,
        errorElement: <RouteErrorFallback />,
        children: [
          { path: "/", element: <HomeRedirect /> },
          {
            element: <ProtectedRoute resource="tours" />,
            children: [{ path: "/tours", element: <ToursPage /> }],
          },
          {
            element: <ProtectedRoute resource="calendario" />,
            children: [{ path: "/calendario", element: <CalendarioPage /> }],
          },
          {
            element: <ProtectedRoute resource="dashboard" />,
            children: [{ path: "/dashboard", element: <DashboardPage /> }],
          },
          {
            element: <ProtectedRoute resource="vagos" />,
            children: [{ path: "/vagos", element: <VagosPage /> }],
          },
          {
            element: <ProtectedRoute resource="transporte" />,
            children: [{ path: "/transporte", element: <TransportePage /> }],
          },
          {
            element: <ProtectedRoute resource="guias" />,
            children: [{ path: "/guias", element: <GuiasPage /> }],
          },
          {
            element: <ProtectedRoute resource="plantillas" />,
            children: [{ path: "/plantillas", element: <PlantillasPage /> }],
          },
          {
            element: <ProtectedRoute resource="compras" />,
            children: [{ path: "/compras", element: <ComprasPage /> }],
          },
          {
            element: <ProtectedRoute resource="reportes" />,
            children: [{ path: "/reportes", element: <ReportesPage /> }],
          },
          {
            element: <ProtectedRoute resource="administracion" />,
            children: [{ path: "/administracion", element: <AdministracionPage /> }],
          },
          {
            element: <ProtectedRoute resource="roles" />,
            children: [{ path: "/roles", element: <RolesPage /> }],
          },
          {
            element: <ProtectedRoute resource="configuracion" />,
            children: [{ path: "/configuracion", element: <ConfiguracionPage /> }],
          },
        ],
      },
    ],
  },
  { path: "*", element: <NotFoundPage /> },
]);

export function AppRouter() {
  return <RouterProvider router={router} />;
}
