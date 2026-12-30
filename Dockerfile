# Imagen de producción de keyloop-web (T-14): build de Vite y nginx:alpine con la plantilla nginx.conf.
FROM node:24-alpine AS build
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY index.html firma.html registro.html tsconfig.json tsconfig.app.json tsconfig.node.json vite.config.ts playwright.config.ts ./
COPY e2e ./e2e
COPY public ./public
COPY src ./src
RUN npm run build

FROM nginx:1.29-alpine
# La imagen oficial sustituye ${API_INTERNA} de la plantilla al arrancar (20-envsubst-on-templates).
ENV API_INTERNA=http://keyloop-api:3000
COPY nginx.conf /etc/nginx/templates/default.conf.template
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1/ || exit 1
