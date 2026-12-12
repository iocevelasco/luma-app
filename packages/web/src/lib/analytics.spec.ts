import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import {
  ANALYTICS_CONSENT_KEY,
  initAnalytics,
  readAnalyticsConsent,
  reopenAnalyticsConsent,
  sanitizeLocation,
  setAnalyticsConsent,
} from '@shared/analytics/ga';

describe('sanitizeLocation', () => {
  it('reemplaza ids de Mongo y UUIDs por :id', () => {
    expect(sanitizeLocation('https://luma-app.site/app/projects/65a1b2c3d4e5f6a7b8c9d0e1/finance')).toBe(
      'https://luma-app.site/app/projects/:id/finance',
    );
    expect(sanitizeLocation('https://luma-app.site/app/x/123e4567-e89b-12d3-a456-426614174000')).toBe(
      'https://luma-app.site/app/x/:id',
    );
  });

  it('saca la query (tokens de activación) y el hash, salvo los utm_*', () => {
    expect(sanitizeLocation('https://luma-app.site/app/reset-password?token=abc123&email=a@b.com#x')).toBe(
      'https://luma-app.site/app/reset-password',
    );
    expect(sanitizeLocation('https://luma-app.site/home?utm_source=ig&ref=juan&utm_campaign=dic')).toBe(
      'https://luma-app.site/home?utm_source=ig&utm_campaign=dic',
    );
  });

  it('borra un token largo metido en la ruta', () => {
    expect(sanitizeLocation('https://luma-app.site/app/activate/aB3_dEf9GhIjKlMnOpQrStUvWxYz0123456789')).toBe(
      'https://luma-app.site/app/activate/:id',
    );
  });

  it('deja las rutas sin ids como están', () => {
    expect(sanitizeLocation('https://luma-app.site/app/projects')).toBe('https://luma-app.site/app/projects');
  });
});

describe('consentimiento', () => {
  const original = Object.getOwnPropertyDescriptor(window, 'localStorage');

  /** Un `localStorage` en memoria: el del entorno de test no siempre existe. */
  beforeEach(() => {
    const data = new Map<string, string>();
    const fake = {
      getItem: (k: string) => data.get(k) ?? null,
      setItem: (k: string, v: string) => void data.set(k, v),
      removeItem: (k: string) => void data.delete(k),
    } as Storage;
    Object.defineProperty(window, 'localStorage', { value: fake, configurable: true });
  });

  afterEach(() => {
    if (original) Object.defineProperty(window, 'localStorage', original);
    else Reflect.deleteProperty(window, 'localStorage');
  });

  it('arranca sin elección y la recuerda', () => {
    expect(readAnalyticsConsent()).toBeNull();
    setAnalyticsConsent('granted');
    expect(window.localStorage.getItem(ANALYTICS_CONSENT_KEY)).toBe('granted');
    expect(readAnalyticsConsent()).toBe('granted');
    reopenAnalyticsConsent();
    expect(readAnalyticsConsent()).toBeNull();
  });

  it('sin id no carga gtag.js', () => {
    initAnalytics(undefined, { sendPageView: false });
    initAnalytics('  ', { sendPageView: false });
    expect(document.querySelector('script[src*="googletagmanager"]')).toBeNull();
  });
});
