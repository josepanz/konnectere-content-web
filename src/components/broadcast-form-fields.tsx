import {
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  RadioGroup,
  RadioGroupItem,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
  Textarea,
} from '@konnectere/ui';
import { useWatch, type UseFormReturn } from 'react-hook-form';
import { SEVERITIES } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import type { BroadcastFormValues } from '../lib/broadcast-schema';

type BroadcastForm = UseFormReturn<BroadcastFormValues>;

function SeverityCategoryFields({ form }: { form: BroadcastForm }) {
  const t = useContentT();
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField
        control={form.control}
        name="severity"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.severity')}</FormLabel>
            <Select value={field.value} onValueChange={field.onChange}>
              <FormControl>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
              </FormControl>
              <SelectContent>
                {SEVERITIES.map((severity) => (
                  <SelectItem key={severity} value={severity}>
                    {t(`severities.${severity}`)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="category"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.category')}</FormLabel>
            <FormControl>
              <Input {...field} maxLength={64} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('broadcast.form.categoryHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </div>
  );
}

/** Título, cuerpo, severidad, categoría y enlace de la difusión. */
export function MessageFields({ form }: { form: BroadcastForm }) {
  const t = useContentT();
  return (
    <>
      <FormField
        control={form.control}
        name="title"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.title')}</FormLabel>
            <FormControl>
              <Input {...field} maxLength={200} autoComplete="off" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <FormField
        control={form.control}
        name="body"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.body')}</FormLabel>
            <FormControl>
              <Textarea {...field} maxLength={5000} className="min-h-28" />
            </FormControl>
            <FormMessage />
          </FormItem>
        )}
      />
      <SeverityCategoryFields form={form} />
      <FormField
        control={form.control}
        name="link"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.link')}</FormLabel>
            <FormControl>
              <Input {...field} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('broadcast.form.linkHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    </>
  );
}

function TargetValueField({ form }: { form: BroadcastForm }) {
  const t = useContentT();
  const targetKind = useWatch({ control: form.control, name: 'targetKind' });
  if (targetKind === 'permission') {
    return (
      <FormField
        control={form.control}
        name="permission"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.permission')}</FormLabel>
            <FormControl>
              <Input {...field} autoComplete="off" />
            </FormControl>
            <FormDescription>{t('broadcast.form.permissionHelp')}</FormDescription>
            <FormMessage />
          </FormItem>
        )}
      />
    );
  }
  return (
    <FormField
      control={form.control}
      name="userIds"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t('broadcast.form.userIds')}</FormLabel>
          <FormControl>
            <Textarea {...field} className="min-h-24 font-mono text-xs" />
          </FormControl>
          <FormDescription>{t('broadcast.form.userIdsHelp')}</FormDescription>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

/** Destinatarios (por permiso o por usuarios) y opción de auditoría. */
export function TargetFields({ form }: { form: BroadcastForm }) {
  const t = useContentT();
  return (
    <>
      <FormField
        control={form.control}
        name="targetKind"
        render={({ field }) => (
          <FormItem>
            <FormLabel>{t('broadcast.form.target')}</FormLabel>
            <FormControl>
              <RadioGroup
                value={field.value}
                onValueChange={field.onChange}
                className="flex flex-col gap-2"
              >
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="permission" />
                  {t('broadcast.form.byPermission')}
                </label>
                <label className="flex items-center gap-2 text-sm">
                  <RadioGroupItem value="users" />
                  {t('broadcast.form.byUsers')}
                </label>
              </RadioGroup>
            </FormControl>
          </FormItem>
        )}
      />
      <TargetValueField form={form} />
      <FormField
        control={form.control}
        name="audit"
        render={({ field }) => (
          <FormItem>
            <div className="flex items-center gap-3">
              <FormControl>
                <Switch checked={field.value} onCheckedChange={field.onChange} />
              </FormControl>
              <FormLabel>{t('broadcast.form.audit')}</FormLabel>
            </div>
            <FormDescription>{t('broadcast.form.auditHelp')}</FormDescription>
          </FormItem>
        )}
      />
    </>
  );
}
