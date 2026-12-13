import type { Permission } from '@konnectere/contracts';
import { RequireAuth, RequirePermission } from '@konnectere/auth-web';
import { ErrorState } from '@konnectere/ui';
import type { ReactElement } from 'react';
import { useContentT } from '../i18n/use-content-t';

function Forbidden() {
  const t = useContentT();
  return (
    <ErrorState
      title={t('common.forbiddenTitle')}
      description={t('common.forbiddenDescription')}
      role="alert"
    />
  );
}

/** Cada ruta exige sesión y el permiso de su sección (el BFF vuelve a validarlo). */
export function guarded(
  permission: Permission | Permission[],
  element: ReactElement,
): ReactElement {
  return (
    <RequireAuth>
      <RequirePermission permission={permission} forbidden={<Forbidden />}>
        {element}
      </RequirePermission>
    </RequireAuth>
  );
}
