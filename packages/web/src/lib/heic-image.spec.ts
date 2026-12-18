import { afterEach, describe, expect, it, vi } from 'vitest';
import { convertHeicIfNeeded } from './heic-image';

describe('convertHeicIfNeeded', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('deja pasar lo que no es HEIC sin tocarlo', async () => {
    const file = new File(['x'], 'foto.jpg', { type: 'image/jpeg' });
    expect(await convertHeicIfNeeded(file)).toEqual({ ok: true, file });
  });

  it('sin createImageBitmap (o un navegador que no abre HEIC) avisa en vez de subirla', async () => {
    vi.stubGlobal('createImageBitmap', undefined);
    expect(await convertHeicIfNeeded(new File(['x'], 'IMG_0001.HEIC', { type: '' }))).toEqual({ ok: false });

    vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValue(new DOMException('no', 'InvalidStateError')));
    expect(await convertHeicIfNeeded(new File(['x'], 'foto.heif', { type: 'image/heif' }))).toEqual({ ok: false });
  });

  it('si el navegador la abre, la devuelve como JPG con el nombre cambiado', async () => {
    vi.stubGlobal('createImageBitmap', vi.fn().mockResolvedValue({ width: 2, height: 2, close: vi.fn() }));
    const getContext = vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue({ drawImage: vi.fn() } as never);
    const toBlob = vi
      .spyOn(HTMLCanvasElement.prototype, 'toBlob')
      .mockImplementation((cb) => cb(new Blob(['jpg'], { type: 'image/jpeg' })));

    const result = await convertHeicIfNeeded(new File(['x'], 'IMG_0001.heic', { type: 'image/heic' }));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.file.name).toBe('IMG_0001.jpg');
      expect(result.file.type).toBe('image/jpeg');
    }
    getContext.mockRestore();
    toBlob.mockRestore();
  });
});
