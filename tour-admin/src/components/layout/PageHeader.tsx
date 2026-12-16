import type { ReactNode } from "react";
import { RouteProfile } from "@/components/brand/RouteProfile";
import { useDocumentMeta } from "@/hooks/useDocumentMeta";

interface PageHeaderProps {
  title: string;
  description: string;
  actions?: ReactNode;
  showRouteMark?: boolean;
}

export function PageHeader({ title, description, actions, showRouteMark = true }: PageHeaderProps) {
  useDocumentMeta({ title, description, shouldIndex: false });

  return (
    <header className="mb-4 flex flex-col gap-4 sm:mb-6 sm:flex-row sm:items-start sm:justify-between">
      <div className="min-w-0">
        {showRouteMark ? <RouteProfile className="mb-3 h-6 w-40 text-content" /> : null}
        <h1 className="font-heading text-2xl text-content sm:text-3xl">{title}</h1>
        <p className="mt-1 text-sm text-content-secondary">{description}</p>
      </div>
      {actions ? <div className="flex shrink-0 flex-wrap gap-2 sm:justify-end">{actions}</div> : null}
    </header>
  );
}
