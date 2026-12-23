ARG BUN_VERSION=1.5.0
FROM oven/bun:${BUN_VERSION}-slim AS runtime

LABEL ai.rizom.brain.watchdog="true"

WORKDIR /app

RUN apt-get update && apt-get install -y --no-install-recommends \
    btrfs-progs curl ca-certificates git tini \
    chromium-headless-shell fontconfig \
    fonts-freefont-ttf fonts-ipafont-gothic fonts-liberation \
    fonts-noto-color-emoji fonts-tlwg-loma-otf fonts-unifont fonts-wqy-zenhei \
    && rm -rf /var/lib/apt/lists/*

ENV BUN_CHROME_PATH=/usr/bin/chromium-headless-shell
ENV XDG_DATA_HOME=/data
ENV XDG_CONFIG_HOME=/config
RUN mkdir -p /app/data /app/cache /app/brain-data && \
    chmod -R 777 /app/data /app/cache /app/brain-data

EXPOSE 8080

HEALTHCHECK --interval=30s --timeout=5s --start-period=60s --retries=3 \
  CMD curl --fail --silent --show-error http://127.0.0.1:8080/health/live || exit 1

ENTRYPOINT ["/usr/bin/tini", "--"]
CMD ["bun", "--no-orphans", "./node_modules/@rizom/brain/dist/brain.js", "start"]

# --- standalone: bake full project into image (brain-cli deploy) ---
FROM runtime AS standalone
# The commit's lockfile pins what the Deploy job checked; .dockerignore keeps
# .git, env files and local state out of the copy below.
COPY package.json bun.lock* ./
RUN test -f bun.lock || { echo "bun.lock is missing: run bun install and commit bun.lock" >&2; exit 1; }
RUN bun install --production --frozen-lockfile --ignore-scripts
COPY . .

# --- fleet: consume reviewed runtime dependencies without resolving updates ---
FROM runtime AS fleet
ARG RUNTIME_IMAGE_TAG
COPY deploy/runtime/${RUNTIME_IMAGE_TAG}/package.json deploy/runtime/${RUNTIME_IMAGE_TAG}/bun.lock ./
RUN bun install --production --frozen-lockfile --ignore-scripts
