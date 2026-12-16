import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { Toaster } from "sonner";
import "./index.css";
import { AuthProvider } from "@/context/AuthContext";
import { ConfigProvider } from "@/context/ConfigContext";
import { QueryProvider } from "@/context/QueryProvider";
import { AppRouter } from "@/router/AppRouter";
import { AppErrorBoundary } from "@/components/errors/AppErrorBoundary";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <AppErrorBoundary>
      <AuthProvider>
        <QueryProvider>
          <ConfigProvider>
            <AppRouter />
            <Toaster closeButton position="top-right" richColors />
          </ConfigProvider>
        </QueryProvider>
      </AuthProvider>
    </AppErrorBoundary>
  </StrictMode>,
);
