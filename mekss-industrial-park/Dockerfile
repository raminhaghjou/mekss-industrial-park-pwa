FROM node:20-alpine AS builder

WORKDIR /app
COPY package.json package-lock.json ./
RUN npm config set registry https://registry.npmjs.org/ \
 && npm config set fetch-retries 5 \
 && npm config set fetch-retry-mintimeout 20000 \
 && npm config set fetch-retry-maxtimeout 120000 \
 && npm config set fetch-timeout 300000 \
 && npm config set maxsockets 3

# نصب اجباری devDependencies (شامل vite) حتی اگر NODE_ENV=production باشد
RUN npm ci --include=dev --no-audit --no-fund \
    && echo "Checking Vite installation..." \
    && npm ls vite \
    && test -x node_modules/.bin/vite

COPY . .
ARG VITE_API_URL=/api/v1
ENV VITE_API_URL=${VITE_API_URL}
RUN ./node_modules/.bin/vite build

FROM nginx:1.27-alpine AS runtime

COPY nginx.conf /etc/nginx/nginx.conf
COPY nginx-site.conf /etc/nginx/karoum-site.conf
RUN mkdir -p /etc/nginx/karoum.d /etc/nginx/certs
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 80
HEALTHCHECK --interval=15s --timeout=3s --start-period=5s --retries=5 \
  CMD wget -q -O - http://127.0.0.1/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
