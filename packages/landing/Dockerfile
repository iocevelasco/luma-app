# Se construye desde la RAÍZ del repo, no desde packages/landing: la landing es
# parte del workspace de pnpm y necesita el lockfile de arriba.
#
# Sin el lockfile del workspace, cada build resuelve el árbol de cero y termina
# fallando con ERESOLVE (lucide-react declara un peer `react@^19.0.0-rc` y el
# repo usa react 19.2.0). Con él, la resolución ya está decidida y el build es
# reproducible.
FROM node:20-alpine AS build

RUN corepack enable && corepack prepare pnpm@8.6.12 --activate

WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
# Todos los package.json del workspace: `--frozen-lockfile` compara el lockfile
# contra los proyectos que encuentra, y si falta uno aborta con "not up to date".
COPY packages/landing/package.json ./packages/landing/
COPY packages/shared/package.json ./packages/shared/
COPY packages/api/package.json ./packages/api/
COPY packages/web/package.json ./packages/web/

RUN pnpm install --frozen-lockfile --prod=false --filter @luma/landing...

COPY shared ./shared
COPY packages/landing ./packages/landing

ARG VITE_APP_URL=http://localhost:5173
ENV VITE_APP_URL=$VITE_APP_URL
# Id de Google Analytics 4 (`G-…`), el mismo que la app. Vacío: sin GA ni aviso.
ARG VITE_GA_MEASUREMENT_ID
ENV VITE_GA_MEASUREMENT_ID=$VITE_GA_MEASUREMENT_ID

RUN pnpm --filter @luma/landing build

FROM nginx:alpine

COPY --from=build /app/packages/landing/dist /usr/share/nginx/html

COPY packages/landing/nginx.conf /etc/nginx/conf.d/default.conf

EXPOSE 8080

CMD ["nginx", "-g", "daemon off;"]
