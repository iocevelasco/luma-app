export type NativeSessionMessage =
  | { type: 'session-ended' }
  | { type: 'session-refreshed'; accessToken: string };

export function readSessionMessage(data: string): NativeSessionMessage | null {
  try {
    const message = JSON.parse(data) as { type?: string; accessToken?: unknown };
    if (message.type === 'session-ended') return { type: 'session-ended' };
    if (message.type === 'session-refreshed' && typeof message.accessToken === 'string' && message.accessToken) {
      return { type: 'session-refreshed', accessToken: message.accessToken };
    }
    return null;
  } catch {
    return null;
  }
}
