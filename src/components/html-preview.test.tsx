import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { buildSrcDoc, HtmlPreview } from './html-preview';

describe('HtmlPreview', () => {
  const hostile =
    '<p>Hola</p><script>window.pwned=1</script><img src=x onerror="window.pwned=2"><a href="javascript:alert(1)">x</a>';

  it('renderiza un iframe con sandbox vacío (sin allow-scripts ni allow-same-origin)', () => {
    render(<HtmlPreview html={hostile} title="Vista" />);
    const frame = screen.getByTitle('Vista');
    expect(frame.tagName).toBe('IFRAME');
    expect(frame.getAttribute('sandbox')).toBe('');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-scripts');
    expect(frame.getAttribute('sandbox')).not.toContain('allow-same-origin');
    expect(frame.getAttribute('referrerpolicy')).toBe('no-referrer');
  });

  it('entrega el HTML por srcdoc y NUNCA lo inserta en el DOM del host', () => {
    const { container } = render(<HtmlPreview html={hostile} title="Vista" />);
    const frame = screen.getByTitle('Vista');
    expect(frame.getAttribute('srcdoc')).toContain('<script>window.pwned=1</script>');
    expect(container.querySelector('script')).toBeNull();
    expect(container.querySelector('img')).toBeNull();
    expect(container.querySelector('a')).toBeNull();
    expect(container.textContent).not.toContain('Hola');
    expect((window as unknown as { pwned?: number }).pwned).toBeUndefined();
  });

  it('el documento lleva una CSP restrictiva sin script-src', () => {
    const doc = buildSrcDoc('<p>x</p>');
    expect(doc.startsWith('<!doctype html>')).toBe(true);
    expect(doc).toContain("default-src 'none'");
    expect(doc).not.toContain('script-src');
    expect(doc).toContain('<p>x</p>');
  });

  it('acepta className adicional', () => {
    render(<HtmlPreview html="" title="v" className="h-10" />);
    expect(screen.getByTitle('v')).toHaveClass('h-10');
  });
});
