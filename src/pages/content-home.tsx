import { useSession } from '@konnectere/auth-web';
import { ErrorState } from '@konnectere/ui';
import { Navigate } from 'react-router';
import { useContentT } from '../i18n/use-content-t';
import { contentPaths } from '../lib/paths';
import { PERM } from '../lib/permissions';

/** Índice del módulo: redirige a la primera sección que la sesión puede ver. */
export function ContentHome() {
  const t = useContentT();
  const { hasPermission } = useSession();
  if (hasPermission(PERM.templatesRead)) return <Navigate to={contentPaths.templates} replace />;
  if (hasPermission(PERM.messagesRead)) return <Navigate to={contentPaths.messages} replace />;
  if (hasPermission(PERM.notificationsSend))
    return <Navigate to={contentPaths.broadcast} replace />;
  return (
    <div className="p-6">
      <ErrorState
        title={t('common.forbiddenTitle')}
        description={t('common.noAccess')}
        role="alert"
      />
    </div>
  );
}
