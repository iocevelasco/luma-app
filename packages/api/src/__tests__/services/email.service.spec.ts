import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * El SDK de Resend NO lanza cuando la API rechaza un mail (remitente sin
 * verificar, destinatario no permitido): devuelve `{ error }`. Tratarlo como
 * éxito dejaba una invitación "enviada" que nunca llegó, y a la persona sin
 * poder entrar.
 */
const send = vi.fn();

async function loadService(apiKey: string | undefined) {
  vi.resetModules();
  vi.doMock('../../config/app.config.js', () => ({
    BINANCE_PAYMENT_CONFIG: undefined,
    EMAIL_CONFIG: { RESEND_API_KEY: apiKey, FROM: 'luma@test.dev', APP_NAME: 'Luma', ENABLED: true },
    SERVER_CONFIG: { APP_URL: 'https://luma.test/app' },
  }));
  vi.doMock('resend', () => ({
    Resend: class {
      emails = { send };
    },
  }));
  const { EmailService } = await import('../../services/email.service.js');
  return EmailService;
}

describe('EmailService.sendAccountActivationEmail', () => {
  beforeEach(() => {
    send.mockReset();
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    vi.spyOn(console, 'warn').mockImplementation(() => undefined);
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });

  // Sin restaurar, los spies de `console` se filtran a los demás archivos.
  afterEach(() => vi.restoreAllMocks());

  it('devuelve true cuando Resend acepta el mail', async () => {
    send.mockResolvedValue({ data: { id: 'mail-1' }, error: null });
    const service = await loadService('re_key');

    await expect(service.sendAccountActivationEmail('ana@x.com', 'tok', 'Ana')).resolves.toBe(true);
    expect(send).toHaveBeenCalledWith(expect.objectContaining({ to: 'ana@x.com' }));
  });

  it('no pierde mails cuando salen varios a la vez con el cliente sin inicializar', async () => {
    send.mockResolvedValue({ data: { id: 'mail-n' }, error: null });
    const service = await loadService('re_key');

    const results = await Promise.all(
      ['a', 'b', 'c', 'd', 'e'].map((n) => service.sendAccountActivationEmail(`${n}@x.com`, 'tok', n)),
    );

    expect(results).toEqual([true, true, true, true, true]);
    expect(send).toHaveBeenCalledTimes(5);
  });

  it('devuelve false cuando Resend rechaza el mail sin lanzar', async () => {
    send.mockResolvedValue({ data: null, error: { name: 'validation_error', message: 'only to yourself' } });
    const service = await loadService('re_key');

    await expect(service.sendAccountActivationEmail('ana@x.com', 'tok', 'Ana')).resolves.toBe(false);
  });

  it('devuelve false cuando el envío lanza', async () => {
    send.mockRejectedValue(new Error('network'));
    const service = await loadService('re_key');

    await expect(service.sendAccountActivationEmail('ana@x.com', 'tok', 'Ana')).resolves.toBe(false);
  });

  it('devuelve false sin API key, y no intenta enviar', async () => {
    const service = await loadService(undefined);

    await expect(service.sendAccountActivationEmail('ana@x.com', 'tok', 'Ana')).resolves.toBe(false);
    expect(send).not.toHaveBeenCalled();
  });

  it('el enlace del mail lleva el token sobre APP_URL', async () => {
    send.mockResolvedValue({ data: { id: 'mail-1' }, error: null });
    const service = await loadService('re_key');

    await service.sendAccountActivationEmail('ana@x.com', 'tok123', 'Ana');

    const sent = send.mock.calls[0]![0] as { html: string; text: string };
    expect(sent.text).toContain('https://luma.test/app/activate?token=tok123');
  });
});

describe('EmailService: contenido', () => {
  beforeEach(() => {
    send.mockReset();
    send.mockResolvedValue({ data: { id: 'mail-1' }, error: null });
    vi.spyOn(console, 'log').mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it('la activación por invitación dice a qué obra y con qué rol', async () => {
    const service = await loadService('re_key');

    await service.sendAccountActivationEmail('beto@x.com', 'tok', 'Beto', {
      inviterName: 'Ana',
      projectName: 'Casa Pérez',
      role: 'supervisor',
    });

    const sent = send.mock.calls[0]![0] as { subject: string; html: string };
    expect(sent.subject).toBe('Te invitaron a Casa Pérez en Luma');
    expect(sent.html).toContain('Casa Pérez');
    expect(sent.html).toContain('Supervisor');
  });

  it('escapa lo que viene de la base: un nombre de obra no puede meter HTML', async () => {
    const service = await loadService('re_key');

    await service.sendProjectInvitation({
      to: 'carla@x.com',
      name: 'Carla',
      projectName: '<script>alert(1)</script>',
      projectId: 'p1',
      role: 'cliente',
    });

    const sent = send.mock.calls[0]![0] as { html: string };
    expect(sent.html).not.toContain('<script>');
    expect(sent.html).toContain('&lt;script&gt;');
  });

  it('el aviso de obra lleva a la ruta del aviso sobre APP_URL', async () => {
    const service = await loadService('re_key');

    await service.sendProjectNotification({
      to: 'ana@x.com',
      name: 'Ana',
      type: 'eventualidad',
      projectName: 'Casa Pérez',
      subjectName: 'Fisura',
      link: '/admin/proyectos/p1/hitos',
    });

    const sent = send.mock.calls[0]![0] as { subject: string; html: string };
    expect(sent.subject).toBe('Eventualidad en Casa Pérez: Fisura');
    expect(sent.html).toContain('https://luma.test/app/admin/proyectos/p1/hitos');
  });

  it('sin tarjeta habilitada, el aviso de fin de prueba no la menciona', async () => {
    const service = await loadService('re_key');

    await service.sendTrialEnding('ana@x.com', 'Ana', 3, new Date('2026-11-01T00:00:00Z'), false);

    const sent = send.mock.calls[0]![0] as { html: string };
    expect(sent.html).not.toContain('tarjeta');
    expect(sent.html).toContain('en bolívares');
  });
});
