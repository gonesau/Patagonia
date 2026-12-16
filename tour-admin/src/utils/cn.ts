import { twMerge } from "tailwind-merge";

type ClassValue = string | false | null | undefined;

/** Joins class names and lets later Tailwind utilities override conflicting earlier ones. */
export function cn(...classValues: ClassValue[]): string {
  return twMerge(classValues.filter(Boolean).join(" "));
}
