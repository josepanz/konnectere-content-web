import { Spinner } from '@konnectere/ui';
import { Suspense, type ReactElement } from 'react';
import { useContentT } from '../i18n/use-content-t';

function RouteLoading() {
  const t = useContentT();
  return (
    <div role="status" className="flex items-center gap-2 p-6 text-sm text-muted-foreground">
      <Spinner />
      {t('common.loading')}
    </div>
  );
}

/** Envuelve una pantalla cargada con `React.lazy` (un chunk por sección) con su estado de carga. */
export function lazyRoute(element: ReactElement): ReactElement {
  return <Suspense fallback={<RouteLoading />}>{element}</Suspense>;
}
