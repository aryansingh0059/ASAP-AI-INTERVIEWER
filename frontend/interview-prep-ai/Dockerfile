# Stage 1: Build static React + Vite bundle using configurable non-secret build args
FROM node:24-trixie-slim AS builder

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY . .

ARG VITE_API_URL=http://localhost:8000
ARG VITE_EMAILJS_SERVICE_ID=""
ARG VITE_EMAILJS_TEMPLATE_ID=""
ARG VITE_EMAILJS_PUBLIC_KEY=""
ARG VITE_CONTACT_EMAIL=""
ARG VITE_CONTACT_GITHUB_URL=""
ARG VITE_CONTACT_GITHUB_USERNAME=""
ARG VITE_CONTACT_LINKEDIN_URL=""
ARG VITE_CONTACT_PROJECT_URL=""

ENV VITE_API_URL=$VITE_API_URL \
    VITE_EMAILJS_SERVICE_ID=$VITE_EMAILJS_SERVICE_ID \
    VITE_EMAILJS_TEMPLATE_ID=$VITE_EMAILJS_TEMPLATE_ID \
    VITE_EMAILJS_PUBLIC_KEY=$VITE_EMAILJS_PUBLIC_KEY \
    VITE_CONTACT_EMAIL=$VITE_CONTACT_EMAIL \
    VITE_CONTACT_GITHUB_URL=$VITE_CONTACT_GITHUB_URL \
    VITE_CONTACT_GITHUB_USERNAME=$VITE_CONTACT_GITHUB_USERNAME \
    VITE_CONTACT_LINKEDIN_URL=$VITE_CONTACT_LINKEDIN_URL \
    VITE_CONTACT_PROJECT_URL=$VITE_CONTACT_PROJECT_URL

RUN npm run build

# Stage 2: Minimal non-root Nginx runtime (UID 101) on actively maintained Alpine 3.24
FROM nginxinc/nginx-unprivileged:mainline-alpine3.24 AS runtime

USER 0
RUN apk update && apk upgrade --no-cache && rm -rf /var/cache/apk/*
USER 101

COPY nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/dist /usr/share/nginx/html

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=5s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:8080/healthz || exit 1

CMD ["nginx", "-g", "daemon off;"]
