FROM node:22-bookworm-slim AS build
# Code lives outside Caravela's /app workspace mount. Only data goes in /app/data.
WORKDIR /opt/mpg
COPY package.json package-lock.json ./
# better-sqlite3 ships ready-made Linux binaries. Without this flag npm tries to
# compile it again, which needs Python and a compiler that this image lacks.
RUN npm ci --ignore-scripts
COPY next.config.ts tsconfig.json postcss.config.mjs ./
COPY scripts ./scripts
COPY drizzle ./drizzle
COPY public ./public
COPY src ./src
# Placeholder values for the build only. Real ones come from Env at run time.
RUN BUILD_STANDALONE=1 CARAVELA_DATA=/tmp/build BETTER_AUTH_SECRET=build-only-placeholder-not-used-at-runtime BETTER_AUTH_URL=http://localhost:3000 npm run build

FROM node:22-bookworm-slim
WORKDIR /opt/mpg
ENV NODE_ENV=production PORT=3000 CARAVELA_DATA=/app/data
# Only what the app needs to run. Next.js leaves these folders out of its standalone build.
COPY --from=build /opt/mpg/.next/standalone ./
COPY --from=build /opt/mpg/.next/static ./.next/static
COPY --from=build /opt/mpg/public ./public
# For the database updates and copies that scripts/start.mjs makes.
COPY --from=build /opt/mpg/scripts ./scripts
COPY --from=build /opt/mpg/drizzle ./drizzle
COPY --from=build /opt/mpg/node_modules/drizzle-orm ./node_modules/drizzle-orm
# Stops the build here if the database parts didn't make it into the image.
RUN CARAVELA_DATA=/tmp/check node scripts/migrate.mjs
EXPOSE 3000
CMD ["node", "scripts/start.mjs"]
