import { afterEach, describe, expect, it, vi } from 'vitest';
import { isNativeApp, notifyNativeSessionEnded, notifyNativeSessionRefreshed } from './native-bridge';

describe('aviso a la app nativa', () => {
  afterEach(() => {
    delete window.ReactNativeWebView;
  });

  it('en el navegador no hay a quién avisar', () => {
    expect(isNativeApp()).toBe(false);
    expect(() => notifyNativeSessionEnded()).not.toThrow();
  });

  it('dentro del WebView la app se reconoce', () => {
    window.ReactNativeWebView = { postMessage: vi.fn() };
    expect(isNativeApp()).toBe(true);
  });

  it('dentro del WebView avisa que la sesión terminó', () => {
    const postMessage = vi.fn();
    window.ReactNativeWebView = { postMessage };

    notifyNativeSessionEnded();

    expect(postMessage).toHaveBeenCalledWith(JSON.stringify({ type: 'session-ended' }));
  });

  it('dentro del WebView avisa el access token renovado', () => {
    const postMessage = vi.fn();
    window.ReactNativeWebView = { postMessage };

    notifyNativeSessionRefreshed('nuevo');

    expect(postMessage).toHaveBeenCalledWith(
      JSON.stringify({ type: 'session-refreshed', accessToken: 'nuevo' }),
    );
  });
});
