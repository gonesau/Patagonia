export function toValidDate(value: unknown): Date | null {
  if (!value) {
    return null;
  }
  let date: Date | null = null;
  if (typeof value === "object" && "toDate" in value && typeof value.toDate === "function") {
    const converted: unknown = value.toDate();
    date = converted instanceof Date ? converted : null;
  } else if (value instanceof Date) {
    date = value;
  } else if (typeof value === "string" || typeof value === "number") {
    date = new Date(value);
  }
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

export function calculateAgeLabel(value: unknown, emptyLabel: string): string {
  const birthDate = toValidDate(value);
  if (!birthDate) {
    return emptyLabel;
  }
  const today = new Date();
  let age = today.getFullYear() - birthDate.getFullYear();
  const monthDiff = today.getMonth() - birthDate.getMonth();
  if (monthDiff < 0 || (monthDiff === 0 && today.getDate() < birthDate.getDate())) {
    age--;
  }
  return age.toString();
}
