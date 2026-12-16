# Jenkins CI/CD Infrastructure

Self-hosted Jenkins infrastructure for **ASAP AI Interviewer**, providing automated testing, security scanning, Docker image builds, and controlled Docker Hub publication.

This infrastructure runs locally using Docker Desktop without requiring AWS or dedicated cloud servers.

---

## 1. Infrastructure Overview

```mermaid
flowchart TD
    A[GitHub Repository] -->|SCM Polling| B[Jenkins Controller]
    U[Developer] -->|localhost:8080| B
    B -->|WebSocket| C[Dedicated Jenkins Agent]

    C --> D[Node.js and npm]
    C --> E[Playwright]
    C --> F[Trivy]
    C --> G[Docker CLI]

    G -->|Docker Socket| H[Docker Desktop Engine]

    H --> I[Isolated Test Containers]
    H --> J[Application Image Builds]
    J --> K[Docker Hub]

    B --> L[Jenkins Home Volume]
    C --> M[Agent Workspace and Cache]
```

### Infrastructure Components

| Component | Configuration |
|---|---|
| Jenkins Controller | `asap-jenkins` |
| Controller Image | `jenkins/jenkins:lts-jdk21` |
| Jenkins Agent Container | `asap-jenkins-agent` |
| Jenkins Node Name | `asap-ci-agent` |
| Agent Image | `asap/jenkins-agent:1.1` |
| Agent Label | `asap-docker-agent` |
| Jenkins Network | `jenkins-network` |
| Controller Executors | 0 |
| Agent Executors | 1 |
| Connection Method | WebSocket |
| Jenkins URL | `http://localhost:8080` |
| Internal Controller URL | `http://asap-jenkins:8080` |
| Pipeline Job | `ASAP-CICD` |

---

## 2. Directory Structure

```text
jenkins/
├── agent/
│   └── Dockerfile
├── docker-compose.yml
├── .env.example
├── .env                        # Local only, ignored by Git
├── .trivyignore
├── security-allowlist.json
└── README.md
```

| File | Responsibility |
|---|---|
| `agent/Dockerfile` | Builds the dedicated Jenkins agent image |
| `docker-compose.yml` | Defines controller and agent infrastructure |
| `.env.example` | Jenkins agent configuration template |
| `.env` | Local runtime configuration and agent secret |
| `.trivyignore` | Trivy vulnerability exception configuration |
| `security-allowlist.json` | Security policy and release authorization |
| `README.md` | Jenkins installation and operations guide |

The root [Jenkinsfile](../Jenkinsfile) defines the complete application CI/CD pipeline.

---

## 3. Prerequisites

Before configuring Jenkins, ensure the following are available:

- Docker Desktop with Linux containers.
- Docker Compose.
- Git.
- GitHub repository access.
- Internet connectivity for dependencies and container images.
- Docker Hub account for image publication.
- Sufficient disk space for Docker images, browser binaries, and build caches.

Verify your environment:

```powershell
docker --version
docker compose version
docker info
git --version
```

Node.js and other CI tools are included inside the dedicated Jenkins agent image.

They do not need to be installed directly inside the Jenkins controller.

---

## 4. Jenkins Controller Setup

> Skip the installation steps if the existing `asap-jenkins` controller is already configured.

### Step 1 — Pull the Jenkins Image

```powershell
docker pull jenkins/jenkins:lts-jdk21
```

### Step 2 — Create Persistent Infrastructure

```powershell
docker volume create jenkins_home
docker volume create jenkins_agent_workspace
docker network create jenkins-network
```

If these resources already exist, reuse them rather than deleting or recreating them.

### Step 3 — Start Jenkins

```powershell
docker run -d `
  --name asap-jenkins `
  --restart unless-stopped `
  --network jenkins-network `
  -p 127.0.0.1:8080:8080 `
  -v jenkins_home:/var/jenkins_home `
  jenkins/jenkins:lts-jdk21
```

The controller is accessible only through the local loopback interface.

The controller does not receive access to the Docker socket.

### Step 4 — Retrieve Initial Administrator Password

For a fresh Jenkins installation:

```powershell
docker exec asap-jenkins cat /var/jenkins_home/secrets/initialAdminPassword
```

Open:

```text
http://localhost:8080
```

Complete the initial setup, install plugins, and create an administrator account.

Do not publish the initial administrator password.

---

## 5. Required Jenkins Plugins

Navigate to:

```text
Manage Jenkins > Plugins
```

Install or verify the following plugins:

| Plugin | Purpose |
|---|---|
| Pipeline | Pipeline execution |
| Pipeline: Declarative | Declarative Jenkinsfile support |
| Git | Source code checkout |
| GitHub | GitHub integration |
| Credentials Binding | Secure credential injection |
| JUnit | Automated test result publishing |
| Timestamper | Timestamped build logs |
| Workspace Cleanup | Clean build workspaces |
| Build Timeout | Build timeout support |

Docker operations are performed through the Docker CLI inside the dedicated agent.

A separate Docker Pipeline plugin is not required by the existing Jenkinsfile.

---

## 6. Disable Controller Build Executors

The Jenkins controller is responsible for orchestration rather than executing application builds.

Navigate to:

```text
Manage Jenkins > Nodes > Built-In Node > Configure
```

Set:

```text
Number of executors: 0
```

Save the configuration.

All application pipeline stages execute on the dedicated Jenkins agent.

---

## 7. Dedicated Jenkins Agent

### Agent Image

The custom agent image is defined in:

[agent/Dockerfile](agent/Dockerfile)

```text
asap/jenkins-agent:1.1
```

### Installed Tools

| Tool | Configuration |
|---|---|
| Java | JDK 21 |
| Node.js | 24.10.0 |
| npm | Included with Node.js |
| Git | Repository operations |
| Docker CLI | Docker engine commands |
| Docker Buildx | Docker build support |
| Docker Compose | Multi-container operations |
| Trivy | 0.77.0 |
| Playwright | 1.66.0 |
| Chromium | Preinstalled |
| MongoMemoryServer Dependencies | Linux runtime libraries |

Trivy installation includes SHA-256 checksum verification.

Playwright Chromium is installed inside:

```text
/ms-playwright
```

The agent runs as the non-root Jenkins user:

```text
UID: 1000
GID: 1000
```

Some base images and system packages are not pinned to immutable digests. Rebuilt agent images should therefore be verified before replacing the working agent.

---

## 8. Create the Jenkins Agent Node

Navigate to:

```text
Manage Jenkins > Nodes > New Node
```

Create a permanent agent using these settings:

| Setting | Value |
|---|---|
| Node Name | `asap-ci-agent` |
| Node Type | Permanent Agent |
| Number of Executors | 1 |
| Remote Root Directory | `/home/jenkins/agent` |
| Labels | `asap-docker-agent` |
| Usage | Only build jobs with matching label expressions |
| Launch Method | Launch agent by connecting it to the controller |
| WebSocket | Enabled |

Save the configuration.

Open the agent page and retrieve its connection secret.

The secret is required to authenticate the inbound agent.

Do not create a duplicate node if `asap-ci-agent` is already configured and online.

---

## 9. Environment Configuration

Copy the template only if `jenkins/.env` does not already exist:

```powershell
if (!(Test-Path jenkins/.env)) {
    Copy-Item jenkins/.env.example jenkins/.env
}
```

Open the environment file:

```powershell
code jenkins/.env
```

Configure:

```dotenv
JENKINS_INTERNAL_URL=http://asap-jenkins:8080

JENKINS_AGENT_NAME=asap-ci-agent

JENKINS_AGENT_SECRET=your_jenkins_agent_secret

DOCKER_GID=0

DOCKERHUB_NAMESPACE=aryan172005
```

Replace the agent secret placeholder with the secret obtained from Jenkins.

### Environment Variables

| Variable | Description |
|---|---|
| `JENKINS_INTERNAL_URL` | Controller URL accessible from the agent container |
| `JENKINS_AGENT_NAME` | Registered Jenkins node name |
| `JENKINS_AGENT_SECRET` | Inbound agent authentication secret |
| `DOCKER_GID` | Docker socket group ID |
| `DOCKERHUB_NAMESPACE` | Docker Hub image namespace |

### Important

Do not configure the internal controller URL as:

```text
http://localhost:8080
```

Inside the agent container, localhost refers to the agent itself.

Use the controller's container hostname on the shared Docker network.

Verify the environment file is ignored by Git:

```powershell
git check-ignore jenkins/.env
```

Expected output:

```text
jenkins/.env
```

Never commit `jenkins/.env`.

---

## 10. Docker Socket Configuration

The dedicated Jenkins agent uses Docker-outside-of-Docker.

Instead of running its own Docker daemon, it communicates with the existing Docker Desktop engine.

The socket is mounted through Docker Compose:

```yaml
volumes:
  - /var/run/docker.sock:/var/run/docker.sock
```

Docker socket access is granted using a supplementary group:

```yaml
user: "1000:1000"

group_add:
  - "${DOCKER_GID:-0}"
```

### Verify Docker Socket Group

On Docker Desktop, the socket group ID must be checked rather than assumed.

Once the agent image has been built, run:

```powershell
$dockerGid = docker run --rm `
  --mount type=bind,source=/var/run/docker.sock,target=/var/run/docker.sock `
  --entrypoint stat `
  asap/jenkins-agent:1.1 `
  -c '%g' /var/run/docker.sock

$dockerGid
```

Update `DOCKER_GID` in `jenkins/.env` with the returned value.

The existing Windows development environment uses group ID `0`.

### Security Considerations

Docker socket access can provide administrative control over the Docker engine despite the agent running as a non-root user.

Therefore:

- Mount the socket only on the dedicated agent.
- Never mount it on the Jenkins controller.
- Do not use `chmod 777` on the Docker socket.
- Do not expose an unauthenticated Docker TCP endpoint.
- Do not execute untrusted pull-request code on this agent.
- Restrict Jenkins job configuration and execution permissions.

---

## 11. Build and Start the Agent

Ensure that the controller is already running and connected to `jenkins-network`.

Check the network:

```powershell
docker network inspect jenkins-network
```

If a manually created controller is not connected:

```powershell
docker network connect jenkins-network asap-jenkins
```

Build and start only the Jenkins agent service:

```powershell
docker compose `
  -f jenkins/docker-compose.yml `
  --env-file jenkins/.env `
  up -d --no-deps --build jenkins-agent
```

Using `--no-deps` avoids unnecessarily starting another controller.

### Verify Connection

```powershell
docker logs --tail 30 asap-jenkins-agent
```

Expected messages:

```text
WebSocket connection open
Connected
```

Open the Jenkins nodes page:

```text
http://localhost:8080/computer/
```

The `asap-ci-agent` node should appear online.

---

## 12. Verify Agent Functionality

Execute the following commands:

```powershell
docker exec asap-jenkins-agent id

docker exec asap-jenkins-agent java -version

docker exec asap-jenkins-agent node --version

docker exec asap-jenkins-agent npm --version

docker exec asap-jenkins-agent git --version

docker exec asap-jenkins-agent docker --version

docker exec asap-jenkins-agent docker compose version

docker exec asap-jenkins-agent trivy --version

docker exec asap-jenkins-agent ls /ms-playwright

docker exec asap-jenkins-agent docker info
```

Test Docker execution:

```powershell
docker exec asap-jenkins-agent docker run --rm hello-world
```

Expected output:

```text
Hello from Docker!
```

Verify controller connectivity:

```powershell
docker exec asap-jenkins-agent curl -s -o /dev/null -w "%{http_code}" http://asap-jenkins:8080/login
```

Expected output:

```text
200
```

---

## 13. Configure the Jenkins Pipeline

From the Jenkins dashboard:

1. Select **New Item**.
2. Enter `ASAP-CICD`.
3. Select **Pipeline**.
4. Create the job.

Under Pipeline configuration, use:

| Setting | Value |
|---|---|
| Definition | Pipeline script from SCM |
| SCM | Git |
| Repository URL | `https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER.git` |
| Branch Specifier | `*/main` |
| Script Path | `Jenkinsfile` |

Save the configuration.

The Jenkinsfile manages pipeline parameters, agent selection, concurrency, retention, timeout, and SCM polling.

For the GitHub repository, authentication is needed only when repository permissions require it.

### SCM Polling

The pipeline defines:

```groovy
triggers {
    pollSCM('H/5 * * * *')
}
```

Jenkins checks GitHub approximately every five minutes for new changes.

No public Jenkins endpoint or GitHub webhook is required for this local SCM polling workflow.

---

## 14. Configure Docker Hub Credentials

Create the following Docker Hub repositories:

```text
aryan172005/asap-ai-backend
aryan172005/asap-ai-frontend
```

Generate a Docker Hub access token with the permissions required to publish images.

Navigate to:

```text
Manage Jenkins > Credentials
```

Under the appropriate credentials store and domain, select **Add Credentials**.

Configure:

| Field | Value |
|---|---|
| Kind | Username with password |
| Username | `aryan172005` |
| Password | Docker Hub access token |
| ID | `dockerhub-credentials` |
| Description | ASAP AI Docker Hub Publishing |

The Jenkinsfile references the credential using:

```groovy
credentialsId: 'dockerhub-credentials'
```

Store the access token in Jenkins Credentials, not in source code or application environment templates.

---

## 15. Execute Pipeline Builds

### Verification Build

Select:

```text
ASAP-CICD > Build with Parameters
```

Use:

```text
PUBLISH_IMAGES = false
DOCKERHUB_NAMESPACE = aryan172005
RELEASE_TAG =
```

This performs testing, security scanning, image builds, and smoke tests without publishing images.

### Docker Hub Publication Build

After reviewing a successful verification build, use:

```text
PUBLISH_IMAGES = true
DOCKERHUB_NAMESPACE = aryan172005
RELEASE_TAG = v1.0.0
```

The release tag is optional and should match the intended release version.

Publication also requires:

- Successful mandatory test suites.
- Passed security policies.
- Verified main branch and source revision.
- Repository owner release authorization.
- Valid Docker Hub credentials.

Do not disable the publishing guard to bypass failed checks.

---

## 16. Persistent Storage

| Volume | Purpose |
|---|---|
| `jenkins_home` | Controller configuration, credentials, plugins, and build history |
| `jenkins_agent_workspace` | Dedicated build agent workspace |
| `jenkins_cache` | Dependency and security scanning caches |

The Compose-managed cache volume may have a project-name prefix in Docker.

Inspect existing volumes:

```powershell
docker volume ls
```

Important cached resources include:

- MongoMemoryServer binaries.
- Trivy vulnerability databases.
- Other files under the agent cache directory.

Playwright Chromium is preinstalled inside the agent image.

The Jenkins infrastructure is independent of application data volumes.

---

## 17. Daily Operations

### Start Jenkins

```powershell
docker start asap-jenkins
docker start asap-jenkins-agent
```

### Stop Jenkins

```powershell
docker stop asap-jenkins-agent
docker stop asap-jenkins
```

### Restart the Agent

```powershell
docker restart asap-jenkins-agent
```

### View Controller Logs

```powershell
docker logs --tail 50 asap-jenkins
```

### View Agent Logs

```powershell
docker logs --tail 50 asap-jenkins-agent
```

### Check Container Status

```powershell
docker ps
```

### Check Docker Storage Usage

```powershell
docker system df
```

Stopping or restarting Jenkins does not require stopping the seven application containers.

Docker Desktop must remain running whenever Jenkins needs to execute builds.

---

## 18. Updating the Agent Image

Before updating the agent:

1. Confirm no Jenkins build is running.
2. Review the agent Dockerfile changes.
3. Preserve workspace and cache volumes.
4. Confirm the existing agent configuration is available.

Rebuild the agent:

```powershell
docker compose `
  -f jenkins/docker-compose.yml `
  --env-file jenkins/.env `
  build --pull jenkins-agent
```

Recreate only the agent:

```powershell
docker compose `
  -f jenkins/docker-compose.yml `
  --env-file jenkins/.env `
  up -d --no-deps --force-recreate jenkins-agent
```

Verify connectivity and installed tools again.

The running application stack and Jenkins controller should remain untouched.

---

## 19. Troubleshooting

### Agent Cannot Connect

Example:

```text
Failed to connect: Handshake error
```

Check:

- Controller container is running.
- Both containers share `jenkins-network`.
- Internal controller URL is correct.
- Node name matches the registered Jenkins node.
- Agent secret is correct.
- WebSocket configuration is enabled.

If an agent secret was exposed, retire the affected node and provision a replacement node with a new name and corresponding secret. Update the agent configuration before reconnecting.

### Docker Socket Missing

Example:

```text
dial unix /var/run/docker.sock:
connect: no such file or directory
```

Check the Docker socket mount in `jenkins/docker-compose.yml`.

### Docker Permission Denied

Check:

```powershell
docker exec asap-jenkins-agent id
docker exec asap-jenkins-agent ls -l /var/run/docker.sock
```

Verify the supplementary group matches the socket group ID.

### Jenkins Pipeline Remains Queued

Check that:

- `asap-ci-agent` is online.
- The agent has one available executor.
- The node label is `asap-docker-agent`.
- No previous non-concurrent build is still executing.

### Jenkinsfile Compilation Error

Validate the pipeline before committing:

```powershell
curl.exe -X POST --user aryan `
  -F "jenkinsfile=<Jenkinsfile" `
  "http://localhost:8080/pipeline-model-converter/validate"
```

Use the authorized Jenkins username and API token.

Expected output:

```text
Jenkinsfile successfully validated.
```

### Image Publication Fails

Review:

- Stage 10 console output.
- Main branch verification.
- Source commit metadata.
- Security policy summaries.
- Release authorization configuration.
- Docker Hub credentials and repository permissions.

---

## 20. Security Practices

- Keep Jenkins bound to the local loopback interface.
- Disable built-in controller executors.
- Run application builds on a dedicated agent.
- Store secrets in Jenkins Credentials or ignored local configuration.
- Never commit environment files.
- Keep Docker Hub publishing disabled by default.
- Verify the source revision before publishing.
- Review security findings before releases.
- Rotate exposed or compromised credentials.
- Preserve vulnerability reports and build evidence.
- Keep Jenkins, plugins, and agent dependencies updated.

The Jenkins controller and agent are local development infrastructure and are not intended to be publicly exposed.

---

## 21. Resource Preservation

Avoid destructive commands such as:

```bash
docker compose down -v
docker volume prune
docker system prune -a --volumes
```

These commands can remove persistent data, unrelated Docker resources, or cached build dependencies.

Before removing or replacing the controller, back up its Jenkins home volume.

The current manually configured controller can continue operating alongside the Compose-managed agent. Migrating the controller into Compose is optional and is not required for the functioning CI/CD pipeline.

---

## 22. Implementation Status

| Component | Status |
|---|---|
| Jenkins Controller | Configured |
| Dedicated Docker Agent | Configured |
| Docker Socket Connectivity | Verified |
| Linux Build Environment | Verified |
| SCM Polling | Implemented |
| Automated Test Execution | Implemented |
| Playwright and Accessibility Testing | Implemented |
| Trivy Security Scanning | Implemented |
| Isolated MongoDB and Redis Testing | Implemented |
| Container Smoke Testing | Implemented |
| Secure Publishing Guard | Implemented |
| Docker Hub Authentication | Verified |
| Docker Hub Image Publication | Completed |
| Automated Production Deployment | Planned |

### Successful Pipeline Milestone

Jenkins Build #19 successfully completed all ten pipeline stages, including Docker Hub image publication and post-build cleanup.

Backend and frontend images are available in their respective Docker Hub repositories.

---

## 23. Related Resources

### Project Resources

- [GitHub Repository](https://github.com/aryansingh0059/ASAP-AI-INTERVIEWER)
- [Backend Docker Image](https://hub.docker.com/r/aryan172005/asap-ai-backend)
- [Frontend Docker Image](https://hub.docker.com/r/aryan172005/asap-ai-frontend)
- [CI/CD Architecture](../docs/CICD.md)
- [Docker Deployment](../docs/DOCKER_DEPLOYMENT.md)
- [Testing Documentation](../docs/TESTING.md)
- [Jenkinsfile](../Jenkinsfile)

### Technology Documentation

- [Jenkins Documentation](https://www.jenkins.io/doc/)
- [Docker Documentation](https://docs.docker.com/)
- [Playwright Documentation](https://playwright.dev/)
- [Trivy Documentation](https://trivy.dev/)

---

Maintained by [Aryan Kumar](https://github.com/aryansingh0059).