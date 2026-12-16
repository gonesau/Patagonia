export type SubmitResult = { ok: true } | { ok: false; errorMessage: string };

export const SUBMIT_OK: SubmitResult = { ok: true };

export function submitFailure(errorMessage: string): SubmitResult {
  return { ok: false, errorMessage };
}
