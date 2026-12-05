FROM node:22-slim
ENV PNPM_HOME="/pnpm"
ENV PATH="$PNPM_HOME:$PATH"
ENV NODE_ENV=production
ENV NEXT_TELEMETRY_DISABLED=1
ENV NEXT_PUBLIC_FIREBASE_USE_EMULATOR=false
ENV PORT=8080
ENV HOSTNAME="0.0.0.0"

RUN corepack enable && corepack prepare pnpm@10.33.0 --activate
WORKDIR /app

COPY package.json pnpm-lock.yaml pnpm-workspace.yaml turbo.json ./
COPY packages ./packages
COPY apps/merchant-web ./apps/merchant-web

RUN pnpm install --frozen-lockfile --filter @dukaan-niti/merchant-web... \
  && pnpm --filter @dukaan-niti/merchant-web... build

EXPOSE 8080
CMD ["sh", "-c", "exec pnpm --filter @dukaan-niti/merchant-web exec next start -H 0.0.0.0 -p ${PORT:-8080}"]
