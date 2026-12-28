/**
 * Textos de la app, en un solo lugar (castellano neutro, tuteo, como las
 * pantallas de sesión de la web). Si la app suma idiomas, este objeto es el
 * que se traduce: ninguna pantalla escribe un texto suelto.
 */
export const copy = {
  brand: {
    tagline: 'Tu app de gestión de obras',
    rights: (year: number) => `© ${year} Luma. Todos los derechos reservados.`,
    legal: 'Términos y Privacidad',
    version: 'Versión',
  },
  welcome: {
    title: 'Tus obras, en orden y en tu bolsillo',
    subtitle: 'Luma junta en un solo lugar lo que pasa en cada obra.',
    points: [
      'Avance, cronograma y tareas al día',
      'Gastos y cobros con su comprobante',
      'Tu equipo y tu cliente, en la misma obra',
    ],
    start: 'Crear una cuenta gratis',
    haveAccount: 'Ya tengo una cuenta',
  },
  common: {
    email: 'Email',
    password: 'Contraseña',
    name: 'Nombre',
    emailPlaceholder: 'ana@estudio.com',
    namePlaceholder: 'Ana Pérez',
    back: 'Volver',
    or: 'o',
    showPassword: 'Mostrar contraseña',
    hidePassword: 'Ocultar contraseña',
    noConnection: 'No hay conexión con Luma.',
    unexpected: 'Algo salió mal. Vuelve a intentarlo.',
    linkFailed: 'No pudimos abrir el enlace. Revisa tu conexión y vuelve a intentarlo.',
    retry: 'Reintentar',
    loading: 'Cargando…',
  },
  reactivate: {
    title: 'Tu cuenta está dada de baja',
    body: (date: string) => `Puedes reactivarla con tus obras como estaban hasta el ${date}.`,
    confirm: 'Reactivar mi cuenta',
    cancel: 'Ahora no',
    failed: 'No pudimos reactivar la cuenta. Vuelve a iniciar sesión.',
  },
  login: {
    title: 'Inicia sesión',
    orEmail: 'o con tu correo y contraseña',
    remember: 'Recordar usuario',
    submit: 'Iniciar sesión',
    forgot: '¿Olvidaste tu contraseña?',
    missingFields: 'Escribe tu correo y tu contraseña.',
    failed: 'No pudimos iniciar sesión.',
    pendingHint: '¿Te invitaron y todavía no elegiste tu contraseña?',
    pendingAction: 'Pide un nuevo enlace de activación',
    googleHint:
      '¿Ingresabas con Google? Usa el botón de Google: si lo conectaste con un Gmail, es posible que tu cuenta no tenga contraseña.',
    googleLinkPending: 'Inicia sesión con tu contraseña y conectaremos tu cuenta de Google.',
    googleLinked: 'Google quedó conectado a tu cuenta.',
    googleLinkFailed: 'Iniciaste sesión, pero no pudimos conectar Google. Conéctalo desde tu cuenta.',
  },
  forgot: {
    title: 'Recuperar contraseña',
    subtitle: 'Te enviaremos un enlace para que elijas una nueva.',
    submit: 'Enviar enlace',
    sent: 'Si existe una cuenta con ese correo, te enviamos las instrucciones.',
    backToLogin: 'Volver a iniciar sesión',
  },
  cta: {
    manageAction: 'Crea una cuenta gratis',
    invitedQuestion: '¿Te invitaron a una obra?',
    invitedAction: 'Revisa tu correo de invitación',
  },
  google: {
    signIn: 'Continuar con Google',
    signupIntro: (email: string) => `Vas a crear una cuenta nueva con ${email}.`,
    signupConfirm: 'Crear cuenta con Google',
    cancel: 'Cancelar',
    unavailable: 'Esta versión de la app no tiene Google. Actualízala para usarlo.',
    playServices: 'Google Play Services no está disponible en este teléfono.',
    failed: 'No pudimos entrar con Google.',
    linkRequired:
      'Ya tienes una cuenta con ese correo. Inicia sesión con tu contraseña una vez y conectaremos tu Google.',
    linkInvited:
      'Ya te invitaron con ese correo. Activa tu cuenta desde el enlace que te llegó por correo.',
    linkOtherGoogle:
      'Tu cuenta de Luma ya tiene otra cuenta de Google conectada. Entra con esa, o con tu contraseña.',
  },
  terms: {
    accept: 'Acepto los ',
    link: 'Términos y la Política de Privacidad',
    required: 'Para crear la cuenta, acepta los Términos.',
  },
  register: {
    title: 'Crear cuenta',
    subtitle: 'Completa tus datos para empezar.',
    confirmPassword: 'Repite la contraseña',
    submit: 'Crear cuenta',
    hasAccount: '¿Ya tienes cuenta?',
    login: 'Inicia sesión',
    nameTooShort: 'El nombre debe tener al menos 2 caracteres.',
    invalidEmail: 'Escribe un correo válido.',
    passwordTooShort: 'La contraseña debe tener al menos 8 caracteres.',
    mismatch: 'Las contraseñas no coinciden.',
    failed: 'No pudimos crear la cuenta.',
  },
  checkEmail: {
    title: 'Revisa tu correo',
    subtitle: 'Te enviamos un enlace para confirmar tu cuenta.',
    afterConfirm: 'Cuando la confirmes, vuelve e inicia sesión.',
    resend: 'Reenviar correo',
    resent: 'Si la cuenta existe, te reenviamos el correo.',
    goToLogin: 'Ir a iniciar sesión',
  },
  invited: {
    title: '¿Te invitaron a una obra?',
    subtitle: 'Quien gestiona la obra te envió un correo para activar tu cuenta.',
    stepGoogle: 'Si te invitaron a un Gmail, entra directo con Google.',
    stepLink: 'Si no, abre el enlace del correo de invitación y elige tu contraseña.',
    stepBack: 'Después vuelve aquí e inicia sesión.',
    askEmail: '¿No te llegó? Escribe tu correo y te enviamos uno nuevo.',
  },
} as const;
