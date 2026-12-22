FROM oven/bun:1.4.5-slim
WORKDIR /app
COPY package.json bun.lock ./
COPY apps/server/package.json apps/server/
COPY apps/web/package.json apps/web/
COPY packages/editor/package.json packages/editor/
RUN bun install --frozen-lockfile --production --filter @docx/server
COPY packages/editor packages/editor
COPY apps/server/src apps/server/src
ENV NODE_ENV=production
# The web app is also served on its Vercel address.
ENV EXTRA_WEB_ORIGINS=https://docx-omega.vercel.app
USER bun
CMD ["bun", "apps/server/src/index.ts"]
