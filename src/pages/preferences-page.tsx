import { PageHeader } from '@konnectere/ui';
import { NotificationPreferences } from '../inbox/notification-preferences';
import { useContentT } from '../i18n/use-content-t';

export function PreferencesPage() {
  const t = useContentT();
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t('mx.prefs.title')} description={t('mx.prefs.description')} />
      <NotificationPreferences />
    </div>
  );
}
