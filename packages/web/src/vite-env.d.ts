/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_API_BASE_URL?: string;
  readonly VITE_APP_VERSION?: string;
  readonly VITE_APP_BUILD_TIME?: string;
  /** Pisa el correo de contacto legal que viene de `@luma/shared`. */
  readonly VITE_LEGAL_CONTACT_EMAIL?: string;
  /** Origen de NexusBot. Vacío en local: queda en localhost:3000. */
  readonly VITE_NEXUSBOT_URL?: string;
  /** Id de GA4 (`G-…`). Vacío: no se carga Analytics ni se muestra el aviso. */
  readonly VITE_GA_MEASUREMENT_ID?: string;
}

interface ImportMeta {
  readonly env: ImportMetaEnv;
}

