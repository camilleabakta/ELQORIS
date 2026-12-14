# ---- Étape 1 : build de l'application (Vite) ----
FROM node:22-alpine AS build
WORKDIR /app

# Variables figées au moment du build (Vite les injecte dans le bundle)
#   VITE_USE_MOCK=false -> interface branchée sur l'API réelle (/api -> /api/ui du backend)
#   VITE_USE_MOCK=true  -> interface sur données simulées (MSW), sans appeler le backend
ARG VITE_USE_MOCK=false
ARG VITE_API_URL=/api
ARG VITE_AUTH_MODE=bearer
ARG VITE_API_TIMEOUT_MS=15000
ENV VITE_USE_MOCK=$VITE_USE_MOCK \
    VITE_API_URL=$VITE_API_URL \
    VITE_AUTH_MODE=$VITE_AUTH_MODE \
    VITE_API_TIMEOUT_MS=$VITE_API_TIMEOUT_MS

COPY package*.json ./
RUN npm ci --no-audit --no-fund
COPY . .
RUN npm run build

# ---- Étape 2 : service des fichiers statiques + proxy /api (nginx) ----
FROM nginx:1.27-alpine
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=15s --timeout=5s --start-period=5s --retries=3 \
    CMD wget -q --spider http://127.0.0.1/ || exit 1
