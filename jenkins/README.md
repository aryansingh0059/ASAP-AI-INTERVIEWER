# Jenkins CI Infrastructure (`asap-jenkins` + `asap-ci-agent`)

This directory contains the reproducible Jenkins infrastructure for **ASAP AI Interviewer**:

- `agent/Dockerfile` — Builds `asap/jenkins-agent:1.1` from `jenkins/inbound-agent:latest-jdk21` + `node:24.10.0-bookworm-slim` + Docker CE CLI/Buildx/Compose + pinned `trivy` (`v0.77.0`, SHA-256 verified) + pre-cached Playwright Chromium (`1.66.0` in `/ms-playwright`) + `MongoMemoryServer` runtime libs.
- `docker-compose.yml` — Defines `jenkins-controller` (`asap-jenkins`) and `jenkins-agent` (`asap-ci-agent`), reusing external persistent volumes `jenkins_home` and `jenkins_agent_workspace` on external network `jenkins-network`.
- `.env.example` — Template for non-committed runtime config (`jenkins/.env`, gitignored).
- `security-allowlist.json` — Time-bounded npm dependency policy exceptions checked by `scripts/security-audit.mjs --ci-policy`.
- `.trivyignore` — Time-bounded Trivy CVE allowlist (`exp:2027-03-31`) aligned with `docs/TEST_REPORT.md`.

---

## 1. Docker Socket Permissions & Security Model

Inside Docker Desktop's Linux VM, `/var/run/docker.sock` is owned `root:root` (`0:0`) with mode `0660`.
The previous agent (`asap-jenkins-agent`) failed with `unix:///var/run/docker.sock: no such file or directory` because `/var/run/docker.sock` was not mounted and no supplementary socket GID was granted.

`jenkins/docker-compose.yml` enables Docker-outside-of-Docker (DooD) on **the dedicated agent only**:

- Mounts `/var/run/docker.sock:/var/run/docker.sock` strictly into `asap-ci-agent` (never into `asap-jenkins`).
- Keeps the container running as non-root `USER jenkins` (`1000:1000`).
- Adds `group_add: ["${DOCKER_GID:-0}"]` so `uid=1000` has read/write socket access without `chmod 777`, `privileged: true`, or unauthenticated TCP.

> **Security Warning:** Read/write access to `/var/run/docker.sock` effectively grants administrative control over the host Docker Engine. Only execute trusted code from approved branches (`*/main`) on `asap-ci-agent`. Never run untrusted pull-request code on this agent.

---

## 2. Securing & Replacing the Exposed Agent (`asap-ci-agent`)

Follow these exact steps to retire `asap-jenkins-agent` and connect `asap-ci-agent`:

1. Copy the template:
   ```powershell
   Copy-Item jenkins\.env.example jenkins\.env
   ```
2. In Jenkins (`http://localhost:8080/computer/new`):
   - Node name: `asap-ci-agent` -> choose **Permanent Agent** -> **Create**.
   - Number of executors: `1`
   - Remote root directory: `/home/jenkins/agent`
   - Labels: `asap-docker-agent`
   - Launch method: **Launch agent by connecting it to the controller** -> check **Use WebSocket**.
   - Click **Save**, copy the newly generated secret from the agent connection page, and paste it into `JENKINS_AGENT_SECRET=...` inside `jenkins/.env` (never commit `jenkins/.env`).
3. Build and start only the new agent container (keeping running `asap-jenkins` untouched):
   ```powershell
   docker compose -f jenkins/docker-compose.yml --env-file jenkins/.env up -d --no-deps --build jenkins-agent
   ```
4. Wait for the `asap-ci-agent` node to appear **Online** (`http://localhost:8080/computer/`). *(Note: if adopting a manually created `asap-jenkins-agent` container running `asap/jenkins-agent:1.0`, remove only the container `docker rm -f asap-jenkins-agent`—keeping `jenkins_agent_workspace` intact—and run step 3 to bring up `asap/jenkins-agent:1.1` cleanly under Compose.)*
5. Set Built-In Controller executors to zero (`http://localhost:8080/computer/(built-in)/configure`):
   - Set **Number of executors** = `0` -> **Save**.

---

## 3. Adopting Existing Manual Controller Into Compose (Optional)

Because `asap-jenkins` was created manually outside Compose using `jenkins_home`, **do not** run `docker compose up` for `jenkins-controller` while the manual `asap-jenkins` container is running. To adopt it safely later:

```powershell
# Preserves jenkins_home volume — NEVER pass -v
docker stop asap-jenkins
docker rm asap-jenkins
docker compose -f jenkins/docker-compose.yml --env-file jenkins/.env up -d
```

---

## 4. Startup & Shutdown Commands

```powershell
# Start / update only the agent (controller already running)
docker compose -f jenkins/docker-compose.yml --env-file jenkins/.env up -d --no-deps jenkins-agent

# Verify agent Docker connectivity & Playwright runtime
docker exec asap-jenkins-agent id
docker exec asap-jenkins-agent docker version
docker exec asap-jenkins-agent docker compose version
docker exec asap-jenkins-agent docker run --rm hello-world
docker exec asap-jenkins-agent trivy --version

# Stop agent only (preserves workspace & application containers)
docker compose -f jenkins/docker-compose.yml --env-file jenkins/.env stop jenkins-agent
```
