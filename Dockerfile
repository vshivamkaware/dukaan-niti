FROM node:22-slim AS base
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app

FROM base AS builder
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/merchant-web ./apps/merchant-web
RUN pnpm install --frozen-lockfile --filter @dukaan-niti/merchant-web...
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_FIREBASE_USE_EMULATOR=false
RUN pnpm --filter @dukaan-niti/merchant-web... build

FROM node:22-slim AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV PORT=8080
ENV HOSTNAME="0.0.0.0"

COPY --from=builder /app/apps/merchant-web/.next/standalone ./
COPY --from=builder /app/apps/merchant-web/.next/static ./apps/merchant-web/.next/static

EXPOSE 8080
CMD ["node", "apps/merchant-web/server.js"]
