import { afterAll, afterEach, beforeAll } from 'vitest';
import { resetBff, server } from './bff';

export function setupBffServer(): void {
  beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
  afterEach(() => {
    server.resetHandlers();
    resetBff();
  });
  afterAll(() => server.close());
}
