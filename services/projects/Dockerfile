# Pinned base image (tag and digest; Dependabot proposes updates); the app runs
# as the unprivileged "node" user.
FROM node:26.15.1-alpine3.24@sha256:dd6f241b9c59c6b93629e3b597f4581a834bce342b9834a68cd6cb264abe113f

ENV NODE_ENV=production
WORKDIR /app

# Install exact versions from the lockfile first so this layer is cached. Then
# apply Alpine's security fixes and remove npm, which the running app never
# uses: less attack surface, and the image scan stays clean (Trivy in ci.yml).
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force \
  && apk upgrade --no-cache \
  && rm -rf /usr/local/lib/node_modules/npm /usr/local/lib/node_modules/corepack \
    /usr/local/bin/npm /usr/local/bin/npx /usr/local/bin/corepack

# Copy only the application source (no COPY . ., no tests, no .env).
COPY src ./src
COPY migrations ./migrations

USER node
EXPOSE 8000
CMD ["node", "src/server.js"]
