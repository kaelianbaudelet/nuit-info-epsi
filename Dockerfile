# Image de build commune : installe et compile tout le monorepo.
FROM node:22-alpine AS build
RUN npm install -g pnpm@11.24.0
WORKDIR /app
COPY . .
RUN pnpm install --frozen-lockfile && pnpm build

# API NestJS
FROM node:22-alpine AS api
WORKDIR /app
COPY --from=build /app /app
ENV NODE_ENV=production PORT=3333
EXPOSE 3333
CMD ["node", "apps/api/dist/main.js"]

# Front statique servi par nginx, /api relayé vers le conteneur de l'API
FROM nginx:1.27-alpine AS web
COPY nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=build /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
