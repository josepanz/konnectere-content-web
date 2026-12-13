import { I18nProvider } from '@konnectere/ui';
import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { ContentInboxProvider } from '../inbox/inbox-context';
import type { StreamSource } from '../inbox/use-inbox';
import { NotificationBell } from '../inbox/notification-bell';
import { NotificationPreferences } from '../inbox/notification-preferences';
import { mx } from '../test/bff-mx-data';
import { renderWithProviders } from '../test/render';
import { setupBffServer } from '../test/setup-msw';
import { makeT } from '../test/t';
import { contentEn } from './catalog-en';
import { contentEs } from './catalog-es';
import { contentText } from './i18n';
import { contentMessages } from './messages';
import { useContentT, useFormatDateTime } from './use-content-t';

setupBffServer();

const placeholders = (text: string) =>
  [...text.matchAll(/(?<!\{)\{(\w+)\}(?!\})/g)].map((m) => m[1]).sort();

const createStream = (): StreamSource => ({
  addEventListener: () => undefined,
  close: () => undefined,
  onerror: null,
});

function sourceFiles(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name);
    if (statSync(path).isDirectory()) return sourceFiles(path);
    return /\.tsx?$/.test(name) &&
      !/\.test\.tsx?$/.test(name) &&
      !path.includes(join('src', 'test'))
      ? [path]
      : [];
  });
}

describe('catálogo content: paridad es/en', () => {
  it('tienen exactamente las mismas claves', () => {
    expect(Object.keys(contentEn).sort()).toEqual(Object.keys(contentEs).sort());
  });
  it('conservan los mismos placeholders por clave', () => {
    for (const key of Object.keys(contentEs)) {
      expect(placeholders(contentEn[key] ?? ''), key).toEqual(placeholders(contentEs[key] ?? ''));
    }
  });
  it('no hay textos vacíos', () => {
    for (const catalog of [contentEs, contentEn]) {
      for (const [key, value] of Object.entries(catalog)) expect(value.trim(), key).not.toBe('');
    }
  });
  it('el namespace es content y registra es y en', () => {
    expect(contentMessages.ns).toBe('content');
    expect(Object.keys(contentMessages.messages).sort()).toEqual(['en', 'es']);
  });
  it('toda clave literal usada en el código existe en el catálogo', () => {
    const keys = Object.keys(contentEs);
    const missing: string[] = [];
    for (const file of sourceFiles('src')) {
      const code = readFileSync(file, 'utf8');
      for (const m of code.matchAll(/\bt\(\s*'([A-Za-z][\w.]*)'/g)) {
        const key = m[1] ?? '';
        if (!keys.some((k) => k === key || k.startsWith(`${key}.`)) && !key.includes('${'))
          missing.push(`${file}: ${key}`);
      }
      for (const m of code.matchAll(/\bt\(\s*`([A-Za-z][\w.]*)\.\$\{/g)) {
        const prefix = `${m[1] ?? ''}.`;
        if (!keys.some((k) => k.startsWith(prefix))) missing.push(`${file}: ${prefix}*`);
      }
    }
    expect(missing).toEqual([]);
  });
});

describe('contentText y makeT', () => {
  it('resuelve idioma y región y cae en es', () => {
    expect(contentText('en', 'nav.content')).toBe('Content');
    expect(contentText('en-US', 'nav.content')).toBe('Content');
    expect(contentText('fr', 'nav.content')).toBe('Contenido');
    expect(contentText('es', 'no.existe')).toBe('no.existe');
  });
  it('los mensajes parametrizados se interpolan en es y en', () => {
    expect(makeT('es')('editor.title', { key: 'welcome', version: 2 })).toBe('welcome · v2');
    expect(makeT('en')('editor.savedNewVersion', { version: 2 })).toBe('Version 2 created.');
    expect(makeT('en')('broadcast.result.recipientsCount', { count: 1 })).toBe('1 user reached');
    expect(makeT('es')('broadcast.result.recipientsCount', { count: 5 })).toBe(
      '5 usuarios alcanzados',
    );
  });
});

describe('render en inglés', () => {
  it('useContentT y useFormatDateTime siguen el idioma del I18nProvider', () => {
    function Probe() {
      const t = useContentT();
      const formatDateTime = useFormatDateTime();
      return (
        <p>{`${t('nav.messages')}|${formatDateTime('2026-12-01T10:00:00.000Z')}|${formatDateTime(null)}`}</p>
      );
    }
    const en = renderWithProviders(
      <I18nProvider locale="en" disablePersistence>
        <Probe />
      </I18nProvider>,
    );
    expect(screen.getByText(/^Messages\|Dec 1, 2026.*\|—$/)).toBeInTheDocument();
    en.unmount();
    renderWithProviders(<Probe />);
    expect(screen.getByText(/^Mensajes\|1 dic 2026.*\|—$/)).toBeInTheDocument();
  });

  it('la campana usa aria-label, textos y fechas en inglés', async () => {
    const user = userEvent.setup();
    mx.inbox = [
      {
        id: 'n1',
        title: 'T1',
        body: 'B1',
        category: 'general',
        severity: 'warning',
        readAt: null,
        createdAt: '2026-12-01T10:00:00.000Z',
      },
    ];
    renderWithProviders(
      <ContentInboxProvider locale="en">
        <NotificationBell createStream={createStream} />
      </ContentInboxProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Notifications, 1 unread' }));
    expect(await screen.findByText('Mark all as read')).toBeInTheDocument();
    expect(screen.getByText('Mark as read')).toBeInTheDocument();
    expect(screen.getByText(/Dec 1, 2026/)).toBeInTheDocument();
  });

  it('un override del operador renombra un texto sin recompilar', async () => {
    const user = userEvent.setup();
    mx.inbox = [];
    renderWithProviders(
      <I18nProvider
        locale="es"
        disablePersistence
        overrides={{ es: { content: { 'mx.inbox.empty': 'Bandeja vacía' } } }}
      >
        <ContentInboxProvider>
          <NotificationBell createStream={createStream} />
        </ContentInboxProvider>
      </I18nProvider>,
    );
    await user.click(await screen.findByRole('button', { name: 'Notificaciones' }));
    expect(await screen.findByText('Bandeja vacía')).toBeInTheDocument();
  });

  it('las preferencias se muestran en inglés', async () => {
    renderWithProviders(
      <ContentInboxProvider locale="en">
        <NotificationPreferences />
      </ContentInboxProvider>,
    );
    expect(await screen.findByText('There are no configurable events.')).toBeInTheDocument();
  });
});
