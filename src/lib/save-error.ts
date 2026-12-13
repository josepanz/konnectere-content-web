import type { TFunction } from '@konnectere/ui';
import { problemDetail, problemStatus } from './problem';

/** Mensaje legible para un error de escritura: 409 (cambió), 428 (falta versión) o el detalle del BFF. */
export function saveErrorMessage(error: unknown, t: TFunction): string {
  const status = problemStatus(error);
  if (status === 409) return problemDetail(error) ?? t('mx.errors.conflict');
  if (status === 428) return t('mx.errors.precondition');
  return problemDetail(error) ?? t('common.unexpectedError');
}

export const isConflict = (error: unknown): boolean => {
  const status = problemStatus(error);
  return status === 409 || status === 428;
};
