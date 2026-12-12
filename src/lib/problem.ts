import { ProblemError } from '@konnectere/contracts';

export function problemStatus(error: unknown): number | undefined {
  return error instanceof ProblemError ? error.status : undefined;
}

/** Texto legible de un error del BFF (`detail` del problem+json) o `undefined`. */
export function problemDetail(error: unknown): string | undefined {
  if (!(error instanceof ProblemError)) return undefined;
  const detail = error.problem.detail;
  if (typeof detail === 'string' && detail) return detail;
  const errors: unknown = error.problem['errors'];
  if (Array.isArray(errors)) {
    const first: unknown = errors[0];
    if (typeof first === 'string') return first;
  }
  return undefined;
}
