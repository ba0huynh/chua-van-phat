FROM oven/bun:1.5-slim AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY . .
RUN bun --bun run build && bun run build:scripts

FROM oven/bun:1.5-slim
WORKDIR /app
ENV NODE_ENV=production HOST=0.0.0.0 PORT=3000
COPY --from=build /app/.output ./.output
COPY --from=build /app/dist-scripts ./scripts
COPY --from=build /app/drizzle ./drizzle
USER bun
EXPOSE 3000
# Migrations run first; if one fails, the new version does not start.
CMD ["sh", "-c", "bun scripts/migrate.js && exec bun .output/server/index.mjs"]
