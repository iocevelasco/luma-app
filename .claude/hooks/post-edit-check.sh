#!/usr/bin/env bash
# Verificación inmediata después de cada Edit/Write.
#
# Por qué existe: CLAUDE.md y DESIGN.md tienen reglas que se cumplen al principio
# de una sesión y se aflojan cuarenta herramientas después — tokens semánticos,
# radios de la escala, i18n en los dos idiomas. Una regla escrita se olvida; un
# hook no.
#
# Sale con código 2 cuando encuentra algo: eso devuelve el texto al modelo como
# feedback y lo obliga a corregir antes de seguir, en vez de dejarlo para CI.
set -uo pipefail

PAYLOAD=$(cat)
FILE=$(printf '%s' "$PAYLOAD" | node -e \
  'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{const j=JSON.parse(s);process.stdout.write(j.tool_input?.file_path||"")}catch{}})')

[ -z "$FILE" ] && exit 0
[ -f "$FILE" ] || exit 0

REPO=$(git rev-parse --show-toplevel 2>/dev/null || pwd)
REL=${FILE#"$REPO"/}
FINDINGS=""

add() { FINDINGS="${FINDINGS}$1"$'\n'; }
lines() { printf '%s' "$1" | sed 's/^/  /'; }

# ── 1. i18n: paridad es ↔ pt ────────────────────────────────────────────────
# Vale para web y para landing. El test de paridad sólo cubre web; acá cubrimos
# los dos y sin esperar a `pnpm test`.
case "$REL" in
  */i18n/locales/*/translation.json)
    PKG_I18N=$(printf '%s' "$REL" | sed 's#/locales/.*##')
    ES="$REPO/$PKG_I18N/locales/es/translation.json"
    PT="$REPO/$PKG_I18N/locales/pt/translation.json"
    if [ -f "$ES" ] && [ -f "$PT" ]; then
      DIFF=$(node -e '
        const fs=require("fs");
        const flat=(o,p="")=>Object.entries(o).flatMap(([k,v])=>{
          const q=p?p+"."+k:k;
          return v&&typeof v==="object"&&!Array.isArray(v)?flat(v,q):[q];
        });
        const [a,b]=process.argv.slice(1).map(f=>new Set(flat(JSON.parse(fs.readFileSync(f,"utf8")))));
        const soloEs=[...a].filter(k=>!b.has(k));
        const soloPt=[...b].filter(k=>!a.has(k));
        if(soloEs.length) console.log("  faltan en pt: "+soloEs.join(", "));
        if(soloPt.length) console.log("  faltan en es: "+soloPt.join(", "));
      ' "$ES" "$PT")
      [ -n "$DIFF" ] && add "i18n — las claves no están en los dos idiomas:"$'\n'"$DIFF"$'\n'"  Toda clave nueva va a es y a pt en el mismo cambio (hay un test de paridad en CI)."
    fi
    ;;
esac

# ── 2. Estilos: tokens semánticos y escala de radio ─────────────────────────
case "$REL" in
  *.tsx|*.jsx)
    RAW=$(grep -nE '(bg|text|border|ring|fill|stroke|from|to|via)-\[#[0-9A-Fa-f]' "$FILE" || true)
    [ -n "$RAW" ] && add "Color crudo — saltea el tema. Usá tokens semánticos (bg-background, bg-card, text-muted-foreground, bg-primary):"$'\n'"$(lines "$RAW")"

    ARB=$(grep -nE 'rounded(-[a-z0-9]+)?-\[' "$FILE" || true)
    [ -n "$ARB" ] && add "Radio arbitrario — el redondeo sale de la escala: rounded-md (8px) en botones, rounded-sm (6px) en inputs, rounded-3xl (28px) en cards. Ver DESIGN.md:"$'\n'"$(lines "$ARB")"

    # En la landing los CTA siguen siendo píldora con relieve. Un relleno verde
    # con un radio de la escala chica es un CTA del sistema anterior que quedó a
    # escuadra. Sólo cuenta la clase suelta: `data-[selected]:bg-primary` (un día
    # del calendario) o `bg-primary/15` (un chip) no son un botón. En el panel el
    # criterio es el contrario (botón `rounded-md`, igual que los Tabs): ahí no
    # aplica.
    case "$REL" in
      packages/landing/*)
        SQUARE=$(grep -nE '(^|[^:a-z-])bg-primary([^-/a-z]|$)' "$FILE" \
          | grep -E '(^|[^:a-z-])rounded-(xs|sm|md|lg|xl|2xl|3xl)([^-a-z0-9]|$)' || true)
        [ -n "$SQUARE" ] && add "CTA a escuadra — en la landing los CTA son píldora con relieve: usá CTA_PRIMARY de src/lib/cta.ts. Ver DESIGN.md:"$'\n'"$(lines "$SQUARE")"
        ;;
    esac

    # Un buscador es SearchField: misma superficie que los Tabs y los botones.
    case "$REL" in
      packages/web/src/components/common/search-field.tsx|packages/web/src/components/ui/*) ;;
      packages/web/*)
        SEARCH=$(grep -nE 'type=("|\{)search' "$FILE" || true)
        [ -n "$SEARCH" ] && add "Buscador armado a mano — usá SearchField (components/common/search-field.tsx): rounded-md, fondo card, sin borde, con sombra. Ver DESIGN.md:"$'\n'"$(lines "$SEARCH")"
        ;;
    esac

    BTN=$(grep -nE '<Button[^>]*className="[^"]*(rounded|shadow)-' "$FILE" || true)
    [ -n "$BTN" ] && add "Button con rounded-* o shadow-* propio — Button ya trae la forma (rounded-md, igual que los Tabs) y sus colores (HeroUI sobre los tokens de Luma); un override rompe el criterio (y un shadow-<color> lo pinta entero):"$'\n'"$(lines "$BTN")"
    ;;
esac

# ── 3. i18n: strings visibles inline en el JSX ──────────────────────────────
# Heurística conservadora: sólo texto entre tags, dos palabras o más, sin llaves.
case "$REL" in
  packages/web/src/*.tsx|packages/landing/src/*.tsx)
    INLINE=$(grep -nE '>[[:space:]]*[A-ZÁÉÍÓÚÑa-záéíóúñ][A-Za-zÁÉÍÓÚÑáéíóúñ]+([[:space:]]+[A-Za-zÁÉÍÓÚÑáéíóúñ,.]+)+[[:space:]]*<' "$FILE" \
      | grep -v '{' | grep -vE '(className|import|from)' || true)
    [ -n "$INLINE" ] && add "Posible string visible inline — ningún texto visible se escribe en el JSX, va por t('clave'). Verificá estas líneas:"$'\n'"$(lines "$INLINE")"
    ;;
esac

# ── 4. Componentes de shadcn: no se editan ──────────────────────────────────
case "$REL" in
  packages/web/src/components/ui/*)
    add "Estás editando un componente de components/ui/. Son adaptadores (shadcn → HeroUI v3, ADR-003): se editan SÓLO para migrarlos según docs/design/heroui-componentes.md o por un cambio del sistema de diseño que deba vivir en el componente. Un ajuste de pantalla se hace por className o envolviéndolo."
    ;;
esac

# ── 5. shared cambió: api y web compilan contra su dist ─────────────────────
case "$REL" in
  packages/shared/src/*)
    add "Tocaste @luma/shared. api y web importan su dist, no su fuente: corré \`pnpm --filter @luma/shared build\` antes de typecheckear o vas a ver errores de tipo que no son reales."
    ;;
esac

# ── 6. El pipeline de index.ts tiene un orden deliberado ────────────────────
case "$REL" in
  packages/api/src/index.ts)
    add "index.ts: el orden del pipeline no es arbitrario — trust proxy antes del rate limit, el handler manual de OPTIONS * antes de cors(), errorHandler al final. Si moviste algo, confirmá que sigue en su lugar."
    ;;
esac

# ── 7. Permisos de obra: la grilla es el único lugar donde se compara un rol ─
# `role === 'supervisor'` repartido por controllers y componentes es exactamente
# la duplicación que la grilla vino a evitar: la copia que se desincroniza es
# siempre la que decide qué botón se muestra.
case "$REL" in
  packages/shared/src/permissions/*|packages/api/src/middleware/project.middleware.ts)
    ;;
  packages/api/src/*|packages/web/src/*)
    ROLECMP=$(grep -nE "(projectRole|\.role|role)[[:space:]]*[!=]==[[:space:]]*'(gerente|supervisor|cliente)'" "$FILE" || true)
    [ -n "$ROLECMP" ] && add "Comparación directa contra un rol de obra — quién puede qué vive en la grilla de packages/shared/src/permissions/. En la API preguntá con req.can('la.capacidad'), en la UI con project.capabilities. Si falta la capacidad, agregala a la grilla:"$'\n'"$(lines "$ROLECMP")"

    # Los flags isOwner/isEditor ya no existen: un `isOwner` que gateaba "editar
    # proveedor" y otro que gateaba "cerrar tarea" son dos capacidades distintas
    # con el mismo nombre. Se pregunta por la de cada acción.
    FLAGS=$(grep -nE "isProjectOwner|isProjectEditor|\.isOwner|\.isEditor|\bis(Owner|Editor)[=:]" "$FILE" || true)
    [ -n "$FLAGS" ] && add "isOwner/isEditor ya no existen — cada acción pregunta por SU capacidad: req.can('provider.manage') en la API, useProjectCapabilities(projectId).can(...) o <Can I=...> en la UI. Un prop de permiso se nombra por la acción (canManage, canReview), no por el rol:"$'\n'"$(lines "$FLAGS")"
    ;;
esac

# ── 8. Plata: cobros y gastos no comparten gate ─────────────────────────────
# Una ruta de gastos gateada con `payment.*` deja que el cliente calcule el
# margen del ejecutante con un curl. Es la regla 13, y es el error de una sola
# palabra que no se ve leyendo el diff.
case "$REL" in
  packages/api/src/routes/*)
    LEAK=$(grep -nE "(expenses|summary|payroll)[^)]*requireCapability\('payment\." "$FILE" || true)
    [ -n "$LEAK" ] && add "Ruta de gastos gateada con una capacidad de cobros — el cliente tiene payment.read y con cobros+gastos despeja tu margen restando. Usá requireCapability('expense.read') o ('expense.write'):"$'\n'"$(lines "$LEAK")"

    # Un cobro es un hecho con fecha: se borra y se carga de nuevo, no se edita.
    PATCHPAY=$(grep -nE "\.patch\(\s*'/payments" "$FILE" || true)
    [ -n "$PATCHPAY" ] && add "PATCH sobre un cobro — los cobros no se editan: corregir el monto in situ deja el saldo cuadrando con una historia que nadie vivió. Se borra y se carga de nuevo (ver CLAUDE.md, sección Plata):"$'\n'"$(lines "$PATCHPAY")"
    ;;
esac

# ── 9. Errores: un solo canal y un solo traductor ───────────────────────────
case "$REL" in
  packages/web/src/lib/error-message.ts)
    ;;
  packages/web/src/hooks/*)
    DUP=$(grep -nE "^function errorMessage" "$FILE" || true)
    [ -n "$DUP" ] && add "errorMessage local en un hook — hay uno solo, en lib/error-message.ts. Un helper por hook hace que la misma falla diga cosas distintas en cada pantalla:"$'\n'"$(lines "$DUP")"
    ;;
esac

# ── 10. E2E: lo que necesita la API se saltea sin API ───────────────────────
# CI corre la suite sin backend. Un spec que inicia sesión —a mano o con una
# sesión guardada de las cuentas fijas— y no llama a `requiresApi()` no se
# saltea: falla esperando un login imposible y tapa con rojo las fallas reales.
case "$REL" in
  e2e/*.spec.ts)
    if grep -qE "registerWith|loginWith|loginAs|authFile\(" "$FILE" && ! grep -q "requiresApi()" "$FILE"; then
      add "Spec que inicia sesión sin requiresApi() — en CI no hay API y va a fallar en vez de saltearse. Importalo de ./helpers/api y llamalo arriba del test.describe."
    fi
    ;;
esac

# ── 11. E2E: las cuentas fijas se piden por clave ───────────────────────────
# Viven en e2e/fixtures/users.json, que es también lo que siembra el seed. Un
# email o una contraseña copiados en un spec se desincronizan del fixture y el
# override por entorno (E2E_<CLAVE>_EMAIL) deja de llegarles.
case "$REL" in
  e2e/*.ts)
    FIXED=$(grep -nE "e2e-(admin|user|gerente|supervisor|contador|cliente|inactive)@luma\.test|E2e(Admin|User|Roles)1234!" "$FILE" || true)
    [ -n "$FIXED" ] && add "Credenciales de una cuenta fija de E2E escritas a mano — pedila por clave: test.use({ storageState: authFile('supervisor') }), loginAs(page, 'cliente') o e2eUser('inactive') de e2e/helpers/users.ts:"$'\n'"$(lines "$FIXED")"
    ;;
esac

# ── 12. Formularios: el error del form llega al campo ───────────────────────
# Un mensaje debajo del campo sin `aria-invalid` en el campo deja el borde
# neutro: la persona ve el texto rojo pero no sabe cuál es el campo. El valor
# sale de la instancia del form: aria-invalid={Boolean(errors.nombre)}.
# Heurística: un archivo con mensajes `errors.x && ...` y ningún aria-invalid.
case "$REL" in
  packages/web/src/components/ui/*) ;;
  packages/web/src/*.tsx)
    MSGS=$(grep -cE "errors(\.|\[)[A-Za-z_]+.*&&" "$FILE" || true)
    ARIA=$(grep -c "aria-invalid" "$FILE" || true)
    if [ "${MSGS:-0}" -gt 0 ] && [ "${ARIA:-0}" -eq 0 ]; then
      add "Formulario con mensajes de error pero ningún campo con aria-invalid — el campo no se pinta en rojo. Agregá aria-invalid={Boolean(errors.campo)} al Input/Textarea/SelectTrigger (o usá FormItem, que lo pone solo). Ver DESIGN.md, \"El error de un campo\"."
    fi
    ;;
esac

# ── 13. Correos: castellano venezolano, sin voseo ───────────────────────────
# Los correos a clientes van en tuteo venezolano ("mira", "puedes"), nunca en
# voseo argentino ("mirá", "podés"). Ver docs/MAIL-CAMPAING.md. Lista corta y
# explícita: una heurística amplia da falsos positivos con las palabras agudas.
case "$REL" in
  packages/api/src/services/email*.ts|packages/api/src/scripts/trial-comeback*.json|packages/api/src/scripts/lib/comeback-email.ts|packages/api/src/scripts/email-preview.ts)
    VOSEO=$(grep -n -i -E "(^|[^[:alpha:]])(mirá|elegí|entrá|usá|llevá|vinculá|adjuntá|retomá|copiá|podés|tenés|querés|sabés|respondé|escribí|olvidate|ingresá|hacé|fijate|avisame|contanos|sumá|revisá|descargá|activá|confirmá|restablecé|escribinos)([^[:alpha:]]|$)" "$FILE" || true)
    [ -n "$VOSEO" ] && add "Voseo en un correo — los correos a clientes van en castellano venezolano con tuteo (mira, puedes, entra). Ver docs/MAIL-CAMPAING.md:"$'\n'"$(lines "$VOSEO")"
    ;;
esac

# ── 14. Cross-browsing: alto de pantalla y zoom de iOS ──────────────────────
# `vh` en iOS incluye la barra de Safari: un drawer o una pantalla a 100vh deja
# el pie debajo. Vale `h-screen` con `supports-[height:100dvh]:h-dvh` en la
# misma línea. Los globals sueltos y las fechas con espacio los frena ESLint.
case "$REL" in
  packages/web/src/components/ui/*) ;;
  packages/web/src/*.tsx|packages/landing/src/*.tsx)
    VH=$(grep -nE '(^|[ "'"'"'`:])(h|min-h|max-h)-(screen|\[[0-9]+vh\])' "$FILE" | grep -v 'dvh' || true)
    [ -n "$VH" ] && add "Alto en vh — en iOS incluye la barra de Safari. Usá dvh (con el vh como fallback: \`h-screen supports-[height:100dvh]:h-dvh\`). Ver CLAUDE.md, Cross-browsing:"$'\n'"$(lines "$VH")"
    ;;
esac

if [ -n "$FINDINGS" ]; then
  printf 'Revisión automática de %s:\n\n%s' "$REL" "$FINDINGS" >&2
  exit 2
fi
exit 0
