import { describe, expect, it } from 'vitest';
import { readSessionMessage } from './session-message';

describe('mensajes del WebView', () => {
  it('reconoce el cierre de sesión', () => {
    expect(readSessionMessage(JSON.stringify({ type: 'session-ended' }))).toEqual({ type: 'session-ended' });
  });

  it('reconoce el access renovado', () => {
    expect(readSessionMessage(JSON.stringify({ type: 'session-refreshed', accessToken: 'nuevo' }))).toEqual({
      type: 'session-refreshed',
      accessToken: 'nuevo',
    });
  });

  it('ignora un aviso incompleto', () => {
    expect(readSessionMessage(JSON.stringify({ type: 'session-refreshed' }))).toBeNull();
    expect(readSessionMessage('no-json')).toBeNull();
  });
});
