import { PageHeader } from '@konnectere/ui';
import { NotificationPreferences } from '../inbox/notification-preferences';
import { useT } from '../i18n/i18n';

export function PreferencesPage() {
  const t = useT();
  return (
    <div className="flex flex-col gap-4 p-6">
      <PageHeader title={t.mx.prefs.title} description={t.mx.prefs.description} />
      <NotificationPreferences />
    </div>
  );
}
