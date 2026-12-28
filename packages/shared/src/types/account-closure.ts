/** Baja de cuenta autoservicio. Lo resuelve la API: la UI no deriva nada. */
export const ACCOUNT_CLOSURE_REASONS = [
  'noLongerUse',
  'tooExpensive',
  'missingFeatures',
  'privacy',
  'other',
] as const;
export type AccountClosureReason = (typeof ACCOUNT_CLOSURE_REASONS)[number];

export interface AccountClosurePreview {
  /** `null`: a esta persona no se le ofrece descuento (no paga, tarjeta, ya lo tomó…). */
  retentionOffer: { percentOff: number; months: number } | null;
  /** Obras que creó y pasan a la papelera con la baja. */
  ownedProjects: number;
  /** Cómo puede confirmar quién es. */
  hasPassword: boolean;
  hasGoogle: boolean;
  /** Días que se puede reactivar antes de que se borren los datos. */
  retentionDays: number;
}

export interface RetentionAccepted {
  percentOff: number;
  months: number;
}

/** `details` del error `ACCOUNT_DEACTIVATED`. */
export interface AccountDeactivatedDetails {
  reactivationToken: string;
  /** ISO 8601: desde ahí ya no se puede reactivar. */
  purgeAt: string;
}
