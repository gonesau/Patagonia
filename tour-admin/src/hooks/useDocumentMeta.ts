import { useEffect } from "react";
import { applyDocumentMeta, type DocumentMeta } from "@/utils/documentMeta";

export function useDocumentMeta({ title, description, shouldIndex }: DocumentMeta): void {
  useEffect(() => {
    applyDocumentMeta({ title, description, shouldIndex }, new URL(window.location.href));
  }, [title, description, shouldIndex]);
}
