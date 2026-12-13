import { Alert, AlertDescription, Button, Input, Label } from '@konnectere/ui';
import { useId, useState } from 'react';
import { useUploadImage } from '../api/messaging-hooks';
import { useT } from '../i18n/i18n';
import { problemDetail } from '../lib/problem';
import { safeImageSrc } from '../lib/safe-url';

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp', 'image/gif'];
/** Tope orientativo (el BFF aplica `IMAGE_MAX_BYTES`, 2 MiB por defecto). */
export const IMAGE_MAX_BYTES = 2_097_152;

interface ImageUploadProps {
  /** `imageKey` actual (vacío = sin imagen). */
  value: string;
  onChange: (key: string) => void;
  /** `imageUrl` ya firmada de un registro existente, sólo para mostrar. */
  existingPreview?: string | undefined;
}

/** Adjunta una imagen: valida tipo/tamaño, la sube por URL prefirmada y deja el `imageKey` en el formulario. */
export function ImageUpload({ value, onChange, existingPreview }: ImageUploadProps) {
  const t = useT();
  const id = useId();
  const upload = useUploadImage();
  const [preview, setPreview] = useState<string | undefined>();
  const [error, setError] = useState<string | undefined>();

  const onFile = async (file: File | undefined) => {
    setError(undefined);
    if (!file) return;
    if (!IMAGE_TYPES.includes(file.type)) return setError(t.mx.image.badType);
    if (file.size > IMAGE_MAX_BYTES)
      return setError(t.mx.image.tooBig(IMAGE_MAX_BYTES / 1_048_576));
    try {
      onChange(await upload.mutateAsync(file));
      setPreview(typeof URL.createObjectURL === 'function' ? URL.createObjectURL(file) : undefined);
    } catch (failure) {
      setError(problemDetail(failure) ?? t.mx.image.error);
    }
  };

  const shown = safeImageSrc(preview ?? existingPreview);
  return (
    <div className="flex flex-col gap-2">
      <Label htmlFor={id}>{t.mx.image.label}</Label>
      <Input
        id={id}
        type="file"
        accept={IMAGE_TYPES.join(',')}
        disabled={upload.isPending}
        onChange={(event) => void onFile(event.target.files?.[0])}
      />
      <p className="text-xs text-muted-foreground">{t.mx.image.help}</p>
      {upload.isPending ? <p role="status">{t.mx.image.uploading}</p> : null}
      {error ? (
        <Alert variant="destructive" role="alert">
          <AlertDescription>{error}</AlertDescription>
        </Alert>
      ) : null}
      {value ? (
        <div className="flex items-center gap-3">
          {shown ? (
            <img src={shown} alt={t.mx.image.alt} className="max-h-24 rounded border" />
          ) : null}
          <span className="text-xs text-muted-foreground">{t.mx.image.attached}</span>
          <Button
            type="button"
            variant="ghost"
            onClick={() => {
              onChange('');
              setPreview(undefined);
            }}
          >
            {t.mx.image.remove}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
