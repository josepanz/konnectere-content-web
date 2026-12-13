import { zodResolver } from '@hookform/resolvers/zod';
import {
  Alert,
  AlertDescription,
  Button,
  Form,
  FormControl,
  FormDescription,
  FormField,
  FormItem,
  FormLabel,
  FormMessage,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Textarea,
  toast,
  useTheme,
} from '@konnectere/ui';
import { useEffect, useMemo } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { z } from 'zod';
import { useSaveLayout } from '../api/hooks';
import type { Layout } from '../api/types';
import { useContentT } from '../i18n/use-content-t';
import { DEFAULT_LAYOUT_COLORS } from '../lib/brand-colors';
import { buildLayoutPreview } from '../lib/layout-preview';
import { problemDetail } from '../lib/problem';
import type { TFunction } from '@konnectere/ui';
import { HtmlPreview } from './html-preview';

const layoutSchema = (t: TFunction) => {
  const color = z.string().regex(/^#[0-9a-fA-F]{6}$/, t('layouts.colorFormat'));
  return z.object({
    brandId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/, t('layouts.brandFormat')),
    name: z.string().trim().min(1, t('common.required')).max(100),
    headerHtml: z.string().max(20_000),
    footerHtml: z.string().max(20_000),
    primaryColor: color,
    backgroundColor: color,
    textColor: color,
  });
};
type LayoutValues = z.infer<ReturnType<typeof layoutSchema>>;

const blank = (brandId: string): LayoutValues => ({
  brandId,
  name: '',
  headerHtml: '',
  footerHtml: '',
  ...DEFAULT_LAYOUT_COLORS,
});

const fromLayout = (layout: Layout): LayoutValues => ({
  brandId: layout.brandId,
  name: layout.name,
  headerHtml: layout.headerHtml,
  footerHtml: layout.footerHtml,
  primaryColor: layout.primaryColor,
  backgroundColor: layout.backgroundColor,
  textColor: layout.textColor,
});

type LayoutForm = ReturnType<typeof useForm<LayoutValues>>;

function BrandField({
  form,
  options,
  disabled,
  showHelp,
}: {
  form: LayoutForm;
  options: { id: string; name: string }[];
  disabled: boolean;
  showHelp: boolean;
}) {
  const t = useContentT();
  return (
    <FormField
      control={form.control}
      name="brandId"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t('layouts.brand')}</FormLabel>
          <Select value={field.value} onValueChange={field.onChange} disabled={disabled}>
            <FormControl>
              <SelectTrigger>
                <SelectValue />
              </SelectTrigger>
            </FormControl>
            <SelectContent>
              {options.map((b) => (
                <SelectItem key={b.id} value={b.id}>
                  {b.name} ({b.id})
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {showHelp ? <FormDescription>{t('layouts.brandHelp')}</FormDescription> : null}
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function HtmlField({
  form,
  name,
  label,
  readOnly,
}: {
  form: LayoutForm;
  name: 'headerHtml' | 'footerHtml';
  label: string;
  readOnly: boolean;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <FormControl>
            <Textarea
              {...field}
              readOnly={readOnly}
              spellCheck={false}
              className="min-h-24 font-mono text-xs"
            />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function ColorField({
  form,
  name,
  label,
  readOnly,
}: {
  form: ReturnType<typeof useForm<LayoutValues>>;
  name: 'primaryColor' | 'backgroundColor' | 'textColor';
  label: string;
  readOnly: boolean;
}) {
  return (
    <FormField
      control={form.control}
      name={name}
      render={({ field }) => (
        <FormItem>
          <FormLabel>{label}</FormLabel>
          <div className="flex items-center gap-2">
            <input
              type="color"
              aria-hidden="true"
              tabIndex={-1}
              disabled={readOnly}
              value={
                /^#[0-9a-fA-F]{6}$/.test(field.value) ? field.value : DEFAULT_LAYOUT_COLORS[name]
              }
              onChange={(event) => field.onChange(event.target.value)}
              className="h-9 w-10 shrink-0 cursor-pointer rounded-md border border-input bg-transparent p-1"
            />
            <FormControl>
              <Input {...field} readOnly={readOnly} maxLength={7} className="font-mono" />
            </FormControl>
          </div>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function NameField({ form, readOnly }: { form: LayoutForm; readOnly: boolean }) {
  const t = useContentT();
  return (
    <FormField
      control={form.control}
      name="name"
      render={({ field }) => (
        <FormItem>
          <FormLabel>{t('layouts.name')}</FormLabel>
          <FormControl>
            <Input {...field} readOnly={readOnly} autoComplete="off" />
          </FormControl>
          <FormMessage />
        </FormItem>
      )}
    />
  );
}

function ColorFields({ form, readOnly }: { form: LayoutForm; readOnly: boolean }) {
  const t = useContentT();
  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <ColorField
        form={form}
        name="primaryColor"
        label={t('layouts.primaryColor')}
        readOnly={readOnly}
      />
      <ColorField
        form={form}
        name="backgroundColor"
        label={t('layouts.backgroundColor')}
        readOnly={readOnly}
      />
      <ColorField form={form} name="textColor" label={t('layouts.textColor')} readOnly={readOnly} />
    </div>
  );
}

export interface LayoutFormSheetProps {
  open: boolean;
  /** `undefined` = crear. */
  layout: Layout | undefined;
  canWrite: boolean;
  /** Marcas que ya tienen layout (en alta, un layout existente se reemplaza). */
  onClose: () => void;
}

/** Formulario, vista previa y envío del layout. */
function useLayoutForm(open: boolean, layout: Layout | undefined, onClose: () => void) {
  const t = useContentT();
  const { brands } = useTheme();
  const save = useSaveLayout();
  const schema = useMemo(() => layoutSchema(t), [t]);
  const firstBrand = brands[0]?.id ?? 'default';
  const form = useForm<LayoutValues>({
    resolver: zodResolver(schema),
    defaultValues: layout ? fromLayout(layout) : blank(firstBrand),
    mode: 'onChange',
  });
  useEffect(() => {
    if (open) form.reset(layout ? fromLayout(layout) : blank(firstBrand));
  }, [open, layout, firstBrand, form]);

  // useWatch tipa los valores como parciales; el formulario siempre arranca con todos los campos (defaultValues).
  const values = useWatch({ control: form.control }) as LayoutValues;
  const previewHtml = useMemo(
    () => buildLayoutPreview(values, t('layouts.previewBody')),
    [values, t],
  );
  const brandOptions = useMemo(() => {
    const ids = new Set(brands.map((b) => b.id));
    const options = brands.map((b) => ({ id: b.id, name: b.name }));
    if (layout && !ids.has(layout.brandId))
      options.push({ id: layout.brandId, name: layout.brandId });
    return options;
  }, [brands, layout]);

  const onSubmit = form.handleSubmit(async (v) => {
    try {
      await save.mutateAsync({ id: layout?.id, input: v, version: layout?.version });
      toast.success(t('layouts.saved'));
      onClose();
    } catch (error) {
      form.setError('root', { message: problemDetail(error) ?? t('common.unexpectedError') });
    }
  });
  return { form, previewHtml, brandOptions, onSubmit, saving: save.isPending };
}

/** Alta/edición de un layout por marca con vista previa en iframe aislado. */
export function LayoutFormSheet({ open, layout, canWrite, onClose }: LayoutFormSheetProps) {
  const t = useContentT();
  const { form, previewHtml, brandOptions, onSubmit, saving } = useLayoutForm(
    open,
    layout,
    onClose,
  );
  const readOnly = !canWrite;
  const rootError = form.formState.errors.root?.message;

  return (
    <Sheet open={open} onOpenChange={(next) => (next ? undefined : onClose())}>
      <SheetContent side="right" className="w-full overflow-y-auto sm:max-w-2xl">
        <SheetHeader>
          <SheetTitle>
            {layout ? t('layouts.editTitle', { brand: layout.brandId }) : t('layouts.createTitle')}
          </SheetTitle>
          <SheetDescription>{t('layouts.description')}</SheetDescription>
        </SheetHeader>
        <Form {...form}>
          <form
            onSubmit={(event) => void onSubmit(event)}
            noValidate
            className="flex flex-col gap-4 px-4 pb-6"
          >
            {readOnly ? (
              <Alert variant="info" role="note">
                <AlertDescription>{t('layouts.readOnly')}</AlertDescription>
              </Alert>
            ) : null}
            <BrandField
              form={form}
              options={brandOptions}
              disabled={layout !== undefined || readOnly}
              showHelp={!layout}
            />
            <NameField form={form} readOnly={readOnly} />
            <HtmlField
              form={form}
              name="headerHtml"
              label={t('layouts.headerHtml')}
              readOnly={readOnly}
            />
            <HtmlField
              form={form}
              name="footerHtml"
              label={t('layouts.footerHtml')}
              readOnly={readOnly}
            />
            <ColorFields form={form} readOnly={readOnly} />
            <div className="flex flex-col gap-1.5">
              <h3 className="text-sm font-semibold">{t('layouts.preview')}</h3>
              <HtmlPreview html={previewHtml} title={t('layouts.previewFrameTitle')} />
            </div>
            {rootError ? (
              <Alert variant="destructive" role="alert">
                <AlertDescription>{rootError}</AlertDescription>
              </Alert>
            ) : null}
            <SheetFooter>
              <Button type="button" variant="outline" onClick={onClose}>
                {t('common.cancel')}
              </Button>
              {canWrite ? (
                <Button type="submit" loading={saving}>
                  {t('common.save')}
                </Button>
              ) : null}
            </SheetFooter>
          </form>
        </Form>
      </SheetContent>
    </Sheet>
  );
}
