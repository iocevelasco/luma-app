/**
 * Quién puede hacer qué en una obra.
 *
 * ESTE ARCHIVO ES LA GRILLA. Si querés cambiar un permiso, cambiás una celda
 * de `PROJECT_CAPABILITIES` y no tocás ningún controller: los routers de la
 * API y los gates de la UI leen de acá. Dos copias de esta tabla —una en el
 * middleware y otra en el frontend— se desincronizan a la primera semana, y
 * la que se desincroniza es siempre la que decide qué botón se muestra.
 *
 * El rol NO se guarda como un string suelto en cada chequeo. Se resuelve una
 * vez por request (ver `project.middleware.ts`) y después todo se pregunta
 * por capacidad, nunca por rol: `can('activity.write')` y no
 * `role === 'supervisor'`. La diferencia importa cuando mañana entre un rol
 * nuevo —un arquitecto, un inspector— y haya que agregarlo en un solo lugar.
 */

/**
 * Rol de una persona **en una obra puntual**, no en la Empresa.
 *
 * - `gerente`: quien la gestiona. Hay un **dueño** —quien la creó
 *   (`Project.createdBy`), que no tiene fila en `ProjectMembership`— y hasta
 *   `MAX_PROJECT_MANAGERS - 1` gerentes más, que sí la tienen. Todos pueden lo
 *   mismo salvo lo que sólo hace el dueño: eliminar la obra.
 * - `supervisor`: está en el sitio. Reporta lo que pasa, no planifica ni
 *   maneja plata. Reemplaza al "Asistente de Obra" de la v1, que era un rol
 *   de Empresa y por eso entraba a TODAS sus obras.
 * - `arquitecto`, `ingeniero` y `disenador`: profesionales de la obra. Hacen lo del
 *   supervisor, planifican el cronograma y las actividades y cargan planos y
 *   documentación. Sin plata y sin gestionar la obra.
 * - `contador`: lleva la plata. Cobros y gastos, nada de obra — no ve
 *   actividades, ni personal, ni proveedores, ni documentación. Es el único
 *   rol además del gerente que ve gastos, y por lo tanto el margen.
 * - `cliente`: quien paga. Sólo lectura, y de una parte acotada.
 *
 * El proveedor NO está acá a propósito: no tiene membresía ni cuenta. Su
 * permiso nace del `ProviderEngagement` y viaja en un enlace firmado.
 */
export type ProjectRole =
  | 'gerente'
  | 'supervisor'
  | 'arquitecto'
  | 'ingeniero'
  | 'disenador'
  | 'contador'
  | 'cliente';

/**
 * Roles que se invitan y por lo tanto se guardan en `ProjectMembership`.
 *
 * Son todos: el dueño de la obra es el único gerente sin fila (se deriva
 * de `createdBy`: una obra sin dueño no existe, y tenerlo en dos lugares abre
 * la puerta a que discrepen), pero un segundo gerente es una invitación como
 * cualquier otra. La excepción es el tope: ver `MAX_PROJECT_MANAGERS`.
 */
export type InvitableProjectRole = ProjectRole;

export const INVITABLE_PROJECT_ROLES: readonly InvitableProjectRole[] = [
  'gerente',
  'supervisor',
  'arquitecto',
  'ingeniero',
  'disenador',
  'contador',
  'cliente',
] as const;

/**
 * Cuántos gerentes puede tener una obra, **contando al dueño**. Es un límite
 * de producto y no de plan: no cambia con la suscripción.
 *
 * Vive acá y no en el controller porque lo necesitan los dos lados: la API
 * para rechazar la invitación número seis, y la pantalla de Equipo para
 * decir "3 de 5" y apagar la opción antes de que alguien la elija.
 */
export const MAX_PROJECT_MANAGERS = 5;

/**
 * La capacidad que hace falta para cambiarle el rol a alguien o sacarlo de la
 * obra. Sumar gente es de cualquier gerente (`project.invite`); tocar a otro
 * gerente es del dueño (`project.manager.write`). Vive acá para que la API y
 * la lista de Equipo pregunten lo mismo sin comparar contra un rol.
 */
export function capabilityToManageMember(memberRole: ProjectRole): Capability {
  return memberRole === 'gerente' ? 'project.manager.write' : 'project.invite';
}

/** ¿Un rol cuenta para el tope de `MAX_PROJECT_MANAGERS`? Hoy sólo el de gerente. */
export function countsTowardManagerLimit(role: ProjectRole): boolean {
  return role === 'gerente';
}

/** Cuántos gerentes hay, cuántos caben todavía y si ya no entra otro. */
export function projectManagerSlots(managerCount: number) {
  const remaining = Math.max(0, MAX_PROJECT_MANAGERS - managerCount);
  return { count: managerCount, max: MAX_PROJECT_MANAGERS, remaining, isFull: remaining === 0 };
}

/**
 * Función de una persona dentro de la Empresa: personal administrativo, no
 * obrero (eso es `CrewMember`). Reusa el vocabulario de los roles de obra para
 * que la persona se llame igual en todos lados, pero **no es un permiso**:
 * figurar acá como supervisor no da acceso a ninguna obra — el acceso se
 * invita obra por obra.
 *
 * `cliente` queda afuera: quien paga no es parte de la Empresa, es parte de
 * una obra puntual (ver `removeMember`, que lo deja intacto a propósito).
 */
export type CompanyStaffRole = Exclude<ProjectRole, 'cliente'>;

export const COMPANY_STAFF_ROLES: readonly CompanyStaffRole[] = [
  'gerente',
  'supervisor',
  'arquitecto',
  'ingeniero',
  'disenador',
  'contador',
] as const;

/**
 * Las acciones que la app sabe gatear. El nombre es `recurso.verbo` y se lee
 * como la fila de la matriz del cliente que lo justifica.
 */
export type Capability =
  // La obra en sí
  | 'project.read'
  | 'project.update'
  | 'project.invite'
  // Agregar, renombrar o archivar las especialidades propias de la obra.
  | 'specialty.manage'
  // Mandar la obra a la papelera y sacarla de ahí. Sólo el gerente: es la
  // única acción que hace desaparecer una obra para todo el equipo.
  | 'project.delete'
  // Sacar o bajarle el rol a otro gerente. Sumarlo es `project.invite`; quitarlo
  // es del dueño de la obra (ver `OWNER_ONLY`).
  | 'project.manager.write'
  // Editar o dar de baja personal de la Empresa (no cargado sólo en esta obra):
  // su jornal liquida todas las obras de la Empresa. Ver `OWNER_ONLY`.
  | 'crew.directory.write'
  // Presupuesto y Consultor IA — información económica interna
  | 'budget.read'
  | 'budget.write'
  | 'advisor.use'
  // Actividades: planificar es del gerente, reportar es del supervisor
  | 'activity.read'
  // Crear es distinto de planificar: el supervisor crea tareas, pero
  // modificarlas (fechas, alcance, cancelar) y borrarlas es del gerente.
  | 'activity.create'
  | 'activity.plan'
  | 'activity.report'
  | 'activity.review'
  | 'activity.evidence.write'
  // Elegir qué fotos de avance ve el cliente. Distinto de subirlas: una foto
  // de obra sin contexto puede restar confianza, así que mostrarla afuera es
  // una decisión aparte. Quien no la tiene sólo recibe las fotos marcadas.
  | 'activity.evidence.publish'
  // Materiales y herramientas
  | 'material.read'
  | 'material.write'
  // El costo estimado de cada material (`estimatedCost`). Es lo presupuestado,
  // no lo pagado: lo pagado está en la factura. Va aparte de `material.read`
  // porque ver qué falta comprar no es ver cuánto cuesta.
  | 'material.cost.read'
  // Facturas de materiales: un gasto acotado. Quien las tiene carga y ve las
  // facturas de lo que compró, pero no Finanzas ni el total gastado.
  | 'material.invoice.read'
  | 'material.invoice.write'
  // Inventario de obra: lo que hay en el patio y el kardex de cada movimiento.
  // Escribir es registrar entradas y salidas (consumo, devolución, merma). Sin
  // costos: el inventario cuenta unidades, no plata.
  | 'inventory.read'
  | 'inventory.write'
  // Mandar material al Depósito General de la Empresa y traerlo de ahí. Es de la
  // Empresa, no de una obra: sólo el dueño de la obra (ver `OWNER_ONLY`).
  | 'inventory.deposit.write'
  // Personal en obra: sumar gente, administrar el roster y la asistencia.
  // Lo que cada uno tiene que hacer son tareas: `activity.*`.
  | 'crew.read'
  | 'crew.create'
  | 'crew.manage'
  | 'crew.attendance.write'
  // Cobros del cliente: el cronograma acordado y lo recibido
  | 'payment.read'
  | 'payment.write'
  // Gastos de la obra. El cliente los ve sólo si el gerente se los abre en la
  // obra (`expensesVisibleToClient`): cobros menos gastos es el margen.
  | 'expense.read'
  | 'expense.write'
  // El resumen con el margen y la nómina. NUNCA para el cliente, ni con los
  // gastos abiertos: ver la lista de gastos es una decisión del gerente, ver
  // su utilidad ya calculada y los jornales del personal no.
  | 'finance.summary.read'
  // Hitos y eventualidades
  | 'milestone.read'
  | 'milestone.report'
  | 'milestone.publish'
  // Documentación de obra: permisos, condiciones del sitio, planos y renders
  | 'document.read'
  | 'document.write'
  // Proveedores: el directorio, la asignación y la plata comprometida
  | 'provider.read'
  // Dar de alta un proveedor desde la obra. Sin `provider.manage` queda sólo
  // en esa obra: la libreta de la Empresa la cuida el gerente.
  | 'provider.create'
  | 'provider.manage'
  | 'provider.assign'
  | 'engagement.write';

/** Lo que hace quien está en el sitio. Los profesionales parten de acá. */
const SUPERVISOR_CAPABILITIES = [
    'project.read',
    'activity.read',
    'activity.create',
    'activity.report',
    'activity.evidence.write',
    'activity.evidence.publish',
    'material.read',
    'material.write',
    'material.cost.read',
    // Carga la factura de lo que compró. Sin `expense.*`: no ve Finanzas, ni
    // cobros, así que tampoco puede calcular el margen.
    'material.invoice.read',
    'material.invoice.write',
    'inventory.read',
    'inventory.write',
    'milestone.read',
    'milestone.report',
    'document.read',
    'crew.read',
    // Suma gente a SU obra —crear o traer de la Empresa—, pero no edita, no
    // da de baja ni saca: el CRUD del roster sigue siendo del gerente.
    'crew.create',
    'crew.attendance.write',
    'provider.read',
    // El que está en la obra encuentra al corralón de la esquina: lo carga
    // desde Compras sin esperar al gerente, pero sólo para esta obra.
    'provider.create',
    'provider.assign',
] as const satisfies readonly Capability[];

/**
 * Arquitecto, ingeniero y diseñador: lo del supervisor, más planificar
 * (`activity.plan`: fechas, alcance, cancelar, borrar) y cargar documentación.
 */
const PROFESSIONAL_CAPABILITIES: readonly Capability[] = [
  // Ven el inventario pero no despachan: quien registra salidas del patio es
  // el gerente o el supervisor que está en el sitio.
  ...SUPERVISOR_CAPABILITIES.filter((capability) => capability !== 'inventory.write'),
  'activity.plan',
  'document.write',
];

/**
 * La grilla. Una fila por rol; lo que no está listado, no se puede.
 *
 * Dos lecturas de la matriz del cliente que conviene tener a la vista porque
 * son las que ajustan permisos respecto de la v1:
 *
 * 1. **El supervisor crea, pero no replanifica.** Es quien está en la obra y
 *    reparte el trabajo del día, así que crea tareas (`activity.create`) y
 *    las mueve por el flujo (`activity.report`). Pero modificar una tarea
 *    —fechas, alcance, responsable, cancelarla— y borrarla es planificar, y
 *    eso queda en el gerente (`activity.plan`). Cerrarla tampoco: eso es
 *    `activity.review`.
 * 2. **El supervisor no ve plata.** Ni presupuesto, ni Consultor, ni montos
 *    de contratación. La matriz le da compras y herramientas, no economía.
 * 3. **El cliente ve cobros; los gastos, sólo si el gerente se los abre.**
 *    `payment.read` sí, `expense.read` sólo con `expensesVisibleToClient`.
 *    No es pudor: con el total cobrado y el total gastado, la utilidad del
 *    ejecutante sale de una resta, y la regla 13 dice que esa cifra no es
 *    visible para el cliente. Por eso abrir los gastos es una decisión de la
 *    obra, nunca del rol, y aun abiertos el cliente no recibe el resumen con
 *    el margen ni la nómina (`finance.summary.read`). El supervisor no tiene
 *    ninguna de las dos — no ve plata.
 * 4. **El supervisor reporta hacia adentro, no hacia el cliente.** Tiene
 *    `milestone.report` (crear una eventualidad interna) pero no
 *    `milestone.publish`, que es lo que hace falta para que un hito tenga
 *    audiencia `cliente`. Su fila en la matriz dice "notificar eventualidades
 *    **solamente al gerente**"; publicar hacia afuera es del gerente.
 *
 * El cliente tiene `provider.read` en la grilla, pero esa capacidad además
 * pasa por el flag `providersVisibleToClient` de la obra — ver
 * `canInProject()`. Compras (`material.*` de lectura) funciona igual con
 * `purchasesVisibleToClient`. Son los únicos permisos que dependen de la obra
 * y no sólo del rol, y por eso los únicos con una excepción escrita.
 */
export const PROJECT_CAPABILITIES: Record<ProjectRole, readonly Capability[]> = {
  gerente: [
    'project.read',
    'project.update',
    'specialty.manage',
    'project.invite',
    'project.delete',
    'project.manager.write',
    'crew.directory.write',
    'budget.read',
    'budget.write',
    'advisor.use',
    'payment.read',
    'payment.write',
    'expense.read',
    'expense.write',
    'finance.summary.read',
    'activity.read',
    'activity.create',
    'activity.plan',
    'activity.report',
    'activity.review',
    'activity.evidence.write',
    'activity.evidence.publish',
    'material.read',
    'material.write',
    'material.cost.read',
    'material.invoice.read',
    'material.invoice.write',
    'inventory.read',
    'inventory.write',
    'inventory.deposit.write',
    'milestone.read',
    'milestone.report',
    'milestone.publish',
    'document.read',
    'document.write',
    'crew.read',
    'crew.create',
    'crew.manage',
    'crew.attendance.write',
    'provider.read',
    'provider.create',
    'provider.manage',
    'provider.assign',
    'engagement.write',
  ],
  supervisor: SUPERVISOR_CAPABILITIES,
  // Arquitecto, ingeniero y diseñador: el trabajo del supervisor más planificar
  // el cronograma y cargar planos y renders, que es lo que aportan. Cerrar una
  // tarea (`activity.review`) y la plata siguen siendo del gerente. Hoy son
  // iguales; si el cliente los separa, cada uno tiene su fila.
  arquitecto: PROFESSIONAL_CAPABILITIES,
  ingeniero: PROFESSIONAL_CAPABILITIES,
  disenador: PROFESSIONAL_CAPABILITIES,
  // La documentación es la columna derecha de la matriz: el cliente accede a
  // permisos, condiciones del sitio, planos y renders. Es lo único operativo
  // que la matriz le abre explícitamente, así que no pasa por ningún flag.
  /**
   * Sólo plata. No tiene `activity.read` ni nada de obra a propósito: su
   * trabajo es conciliar cobros y gastos, y darle acceso al resto "por las
   * dudas" convierte un rol acotado en un segundo gerente.
   *
   * Sí ve gastos, y por lo tanto el margen. Es inevitable: no se puede llevar
   * la contabilidad de una obra sin ver los dos lados.
   */
  contador: [
    'project.read',
    'payment.read',
    'payment.write',
    'expense.read',
    'expense.write',
    'finance.summary.read',
  ],
  cliente: [
    'project.read',
    'activity.read',
    // Ve el cronograma acordado y lo que pagó — su fila de la matriz. Los
    // cobros arrancan abiertos (`paymentsVisibleToClient`) porque siempre los
    // vio; el gerente puede cerrarlos.
    'payment.read',
    // Gastos y sus comprobantes: sólo si el gerente los abre en la obra
    // (`expensesVisibleToClient`). Con el total cobrado y el total gastado el
    // margen del ejecutante sale de una resta (regla 13), así que es una
    // decisión explícita y nunca viene por default. Sin `finance.summary.read`.
    'expense.read',
    // Lee hitos, pero sólo los de audiencia `cliente` — ese filtro no es un
    // permiso sino parte de la consulta, y vive en el controller.
    'milestone.read',
    'document.read',
    'provider.read',
    // Compras, con sus costos y facturas: sólo si el gerente lo habilita en
    // la obra (`purchasesVisibleToClient`). Se usa cuando el cliente paga
    // por porcentaje de ejecución y tiene que poder ver en qué se gasta.
    'material.read',
    'material.cost.read',
    'material.invoice.read',
  ],
} as const;

/** Los flags de la obra que le abren (o cierran) una sección al cliente. */
export const CLIENT_VISIBILITY_FLAGS = [
  'providersVisibleToClient',
  'purchasesVisibleToClient',
  'expensesVisibleToClient',
  'paymentsVisibleToClient',
] as const;

export type ClientVisibilityFlag = (typeof CLIENT_VISIBILITY_FLAGS)[number];

/** Capacidades que además dependen de un flag de la obra, no sólo del rol. */
const CLIENT_GATED_BY_PROJECT_FLAG: Partial<Record<Capability, ClientVisibilityFlag>> = {
  'provider.read': 'providersVisibleToClient',
  'material.read': 'purchasesVisibleToClient',
  'material.cost.read': 'purchasesVisibleToClient',
  'material.invoice.read': 'purchasesVisibleToClient',
  'expense.read': 'expensesVisibleToClient',
  'payment.read': 'paymentsVisibleToClient',
};

/**
 * Flags que, **sin dato**, cuentan como abiertos. Los demás niegan por no saber.
 * Sólo los cobros: el cliente ya los veía antes de que existiera el flag, y
 * cerrárselos a todas las obras existentes por un campo que todavía no tienen
 * sería quitarle un acceso sin que nadie lo decida. Una obra con
 * `paymentsVisibleToClient: false` explícito sí los cierra.
 */
const OPEN_WITHOUT_DATA: ReadonlySet<ClientVisibilityFlag> = new Set(['paymentsVisibleToClient']);

/**
 * Lo que de la fila `gerente` sólo tiene **quien creó la obra**. Los demás
 * gerentes hacen todo lo del resto de la fila.
 *
 * - `project.delete`: mandar la obra a la papelera libera un lugar del plan
 *   del dueño, y restaurarla ya era sólo de `createdBy`.
 * - `project.manager.write`: sacar o degradar a otro gerente. Si cualquiera
 *   pudiera, dos gerentes podrían sacarse entre sí.
 * - `crew.directory.write`: el jornal del personal de la Empresa lo lee la
 *   liquidación de todas sus obras; otro gerente cambiaría la plata de obras
 *   donde no está invitado.
 * - `inventory.deposit.write`: el Depósito General es de la Empresa dueña de la
 *   obra; otro gerente puede ser de otra Empresa y movería su stock.
 * - `provider.manage`: la libreta de proveedores es de la Empresa dueña de la
 *   obra, y otro gerente puede ser de otra Empresa: vería los proveedores de
 *   todas sus obras.
 *
 * Una capacidad nueva del gerente tiene que decidir si entra acá.
 */
const OWNER_ONLY: readonly Capability[] = [
  'project.delete',
  'project.manager.write',
  'provider.manage',
  'crew.directory.write',
  'inventory.deposit.write',
];

/** Lo que de la obra necesita saber `canInProject` para resolver las excepciones. */
export interface ProjectCapabilityContext {
  providersVisibleToClient: boolean;
  /** Ausente cuenta como `false`: negar por no saber. */
  purchasesVisibleToClient?: boolean;
  /** Ausente cuenta como `false`: negar por no saber. */
  expensesVisibleToClient?: boolean;
  /** Ausente cuenta como `true`: ver `OPEN_WITHOUT_DATA`. */
  paymentsVisibleToClient?: boolean;
}

/**
 * ¿Este rol puede hacer esto en esta obra? Única función que responde la
 * pregunta, en la API y en la UI.
 *
 * `project` es opcional porque la mayoría de las capacidades no dependen de
 * la obra. Si falta y la capacidad sí dependía de un flag, devuelve `false`:
 * negar por no saber es el default correcto de un permiso.
 */
export function canInProject(
  role: ProjectRole,
  capability: Capability,
  project?: ProjectCapabilityContext,
  options: Pick<CapabilityOptions, 'isOwner'> = {},
): boolean {
  if (!PROJECT_CAPABILITIES[role].includes(capability)) return false;

  // Sin `isOwner` vale `false`: si un call site se olvida de pasarlo, el dueño
  // pierde el botón y se nota; al revés, otro gerente borraría la obra.
  if (OWNER_ONLY.includes(capability) && options.isOwner !== true) return false;

  if (role === 'cliente') {
    const flag = CLIENT_GATED_BY_PROJECT_FLAG[capability];
    if (flag) {
      const value = project?.[flag];
      return value === undefined ? OPEN_WITHOUT_DATA.has(flag) : value === true;
    }
  }

  return true;
}

/**
 * ¿Es una capacidad de sólo mirar? Son las que quedan cuando la suscripción de
 * la Empresa dueña de la obra venció: se ve todo, no se cambia nada.
 *
 * Va por convención de nombre (`recurso.read`) y no por una lista aparte a
 * propósito: una capacidad nueva de lectura entra sola, y una de escritura
 * nunca se cuela en el modo sólo lectura por olvidarse de sacarla de la lista.
 */
export function isReadCapability(capability: Capability): boolean {
  return capability.endsWith('.read');
}

export interface CapabilityOptions {
  /** La suscripción de la Empresa dueña de la obra venció: sólo lectura. */
  readOnly?: boolean;
  /** Quien pregunta creó la obra (`Project.createdBy`). Ver `OWNER_ONLY`. */
  isOwner?: boolean;
}

/** Todo lo que un rol puede hacer en una obra concreta, flags ya aplicados. */
export function capabilitiesInProject(
  role: ProjectRole,
  project?: ProjectCapabilityContext,
  options: CapabilityOptions = {},
): Capability[] {
  return PROJECT_CAPABILITIES[role].filter(
    (capability) =>
      canInProject(role, capability, project, options) &&
      (!options.readOnly || isReadCapability(capability)),
  );
}
