# Versión web de LATGPS (la misma app de iPhone y Android, exportada como sitio estático).
# Etapa 1: Node compila la app con `expo export`. Etapa 2: nginx sirve los archivos (imagen final ~25 MB, sin Node).
#
# Las variables EXPO_PUBLIC_* quedan escritas dentro del JavaScript al compilar: se pasan como build args,
# no como variables del contenedor. Nunca pongas aquí claves secretas: todo lo EXPO_PUBLIC_ es visible en el navegador.

FROM node:22-alpine AS build
WORKDIR /app

# Dependencias primero, para aprovechar la caché de Docker si solo cambia el código.
COPY package.json package-lock.json .npmrc ./
RUN npm ci --no-audit --no-fund

COPY . .

# mock = datos simulados (demo) · http = backend real.
ARG EXPO_PUBLIC_API_MODE=mock
ARG EXPO_PUBLIC_API_URL
ARG EXPO_PUBLIC_WS_URL
ENV EXPO_PUBLIC_API_MODE=$EXPO_PUBLIC_API_MODE \
    EXPO_PUBLIC_API_URL=$EXPO_PUBLIC_API_URL \
    EXPO_PUBLIC_WS_URL=$EXPO_PUBLIC_WS_URL \
    NODE_ENV=production \
    CI=1

RUN npx expo export --platform web --output-dir dist

FROM nginx:1.27-alpine
COPY deploy/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 CMD wget -qO- http://127.0.0.1/healthz || exit 1
