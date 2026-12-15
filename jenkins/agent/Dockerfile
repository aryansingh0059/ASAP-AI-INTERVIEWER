
# Stage 1: Node.js runtime
FROM node:24.10.0-bookworm-slim AS node-runtime

# Stage 2: Jenkins inbound build agent
FROM jenkins/inbound-agent:latest-jdk21

USER root

# Install required system utilities & MongoMemoryServer runtime libraries
RUN apt-get update && apt-get install -y --no-install-recommends \
    ca-certificates \
    curl \
    git \
    bash \
    gnupg \
    unzip \
    jq \
    build-essential \
    python3 \
    libcurl4 \
    libssl3 \
    libkrb5-3 \
    && rm -rf /var/lib/apt/lists/*

# Install Node.js and npm
COPY --from=node-runtime /usr/local/bin/node /usr/local/bin/node
COPY --from=node-runtime /usr/local/lib/node_modules /usr/local/lib/node_modules

RUN ln -sf /usr/local/lib/node_modules/npm/bin/npm-cli.js /usr/local/bin/npm \
    && ln -sf /usr/local/lib/node_modules/npm/bin/npx-cli.js /usr/local/bin/npx

# Configure the official Docker package repository
RUN install -m 0755 -d /etc/apt/keyrings \
    && curl -fsSL https://download.docker.com/linux/debian/gpg \
       -o /etc/apt/keyrings/docker.asc \
    && chmod a+r /etc/apt/keyrings/docker.asc \
    && . /etc/os-release \
    && echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/debian $VERSION_CODENAME stable" \
       > /etc/apt/sources.list.d/docker.list

# Install Docker client tools (CLI, Buildx, Compose v2/v5)
RUN apt-get update && apt-get install -y --no-install-recommends \
    docker-ce-cli \
    docker-buildx-plugin \
    docker-compose-plugin \
    && rm -rf /var/lib/apt/lists/*

# Install pinned Trivy scanner binary with SHA-256 checksum verification
ARG TRIVY_VERSION=0.77.0
RUN ARCH="$(dpkg --print-architecture)" \
    && case "$ARCH" in amd64) TARCH="64bit" ;; arm64) TARCH="ARM64" ;; *) echo "Unsupported arch: $ARCH"; exit 1 ;; esac \
    && TARBALL="trivy_${TRIVY_VERSION}_Linux-${TARCH}.tar.gz" \
    && curl -fsSL "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/${TARBALL}" -o "/tmp/${TARBALL}" \
    && curl -fsSL "https://github.com/aquasecurity/trivy/releases/download/v${TRIVY_VERSION}/trivy_${TRIVY_VERSION}_checksums.txt" -o /tmp/trivy_checksums.txt \
    && (cd /tmp && grep " ${TARBALL}$" trivy_checksums.txt | sha256sum -c -) \
    && tar -xzf "/tmp/${TARBALL}" -C /usr/local/bin trivy \
    && chmod 0755 /usr/local/bin/trivy \
    && rm -f "/tmp/${TARBALL}" /tmp/trivy_checksums.txt

# Pre-install Playwright Chromium (1.66.0 matching package-lock.json) + Linux shared libraries
ARG PLAYWRIGHT_VERSION=1.66.0
ENV PLAYWRIGHT_BROWSERS_PATH=/ms-playwright
ENV TRIVY_CACHE_DIR=/home/jenkins/.cache/trivy
RUN mkdir -p /ms-playwright \
    && npm_config_cache=/tmp/npm-cache npx --yes "playwright-core@${PLAYWRIGHT_VERSION}" install --with-deps chromium \
    && chmod -R a+rX /ms-playwright \
    && rm -rf /tmp/npm-cache /var/lib/apt/lists/*

# Configure agent workspace & cache directories for non-root jenkins user
RUN mkdir -p /home/jenkins/agent /home/jenkins/.cache/trivy /home/jenkins/.cache/mongodb-memory-server \
    && chown -R jenkins:jenkins /home/jenkins/agent /home/jenkins/.cache

USER jenkins

WORKDIR /home/jenkins/agent
