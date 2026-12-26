# Shipcheck

Shipcheck is a small Express dashboard. It shows the running environment, release commit and uptime. The deployment workflow builds a Docker image, checks it on the GitHub runner, publishes it to private Amazon ECR and asks EC2 to run that exact image through AWS Systems Manager.

## Local test on Windows

Use Node.js 24 and run these commands in the folder containing package.json.

```powershell
npm.cmd ci
npm.cmd test
npm.cmd start
```

Open [localhost on port 3000](http://localhost:3000/). In a second terminal, run `npm.cmd run smoke`. Press Ctrl+C in the server terminal to stop it.

For Docker Desktop with Linux containers, run `docker compose up --build` and open [localhost on port 8080](http://localhost:8080/). Stop it with `docker compose down`. Local Compose builds the app service with revision `local`. The cloud configuration lives separately in [ops/compose.ec2.yaml](ops/compose.ec2.yaml).

| Route | What to check |
| --- | --- |
| `GET /` | Dashboard and Refresh button |
| `GET /health` | Status is ok and revision matches the release |
| `GET /api/hello` | Greeting, environment and revision |
| Unknown path | HTTP 404 with a JSON response |

## GitHub Actions

| Event | What happens |
| --- | --- |
| Pull request to main | CI runs Node tests, simulated deployment tests, configuration checks and a Docker smoke test. AWS credentials are unavailable to this job. |
| Push to main or manual run on main | Shipcheck CI and CD calls the same CI workflow, then builds and checks the release image. |
| Deployment disabled or unset | The run summary shows the exact GitHubSubject for AWS setup. No image is published. |
| Deployment enabled | A successful test job allows publishing and deployment. A stale commit or missing AWS setting stops the release. |

See [AWS setup and troubleshooting](docs/DEPLOY.md). Reuse the existing Shipcheck stack if you have one. A new stack starts billable AWS resources. The workflow never provisions AWS resources itself.

## Repository settings

Open **Settings → Secrets and variables → Actions**. Use repository-level values from **CloudFormation → your Shipcheck stack → Outputs**.

| Type | Name | Value |
| --- | --- | --- |
| Secret | AWS_ROLE_ARN | AwsRoleArn |
| Secret | EC2_INSTANCE_ID | InstanceId |
| Variable | AWS_REGION | Region |
| Variable | ECR_REPOSITORY | EcrRepository name only |
| Variable | DEPLOY_DOCUMENT | DeploymentDocument |
| Variable | DEPLOY_ENABLED | Set to `true` last, after the EC2 host is ready |

Run **Actions → Shipcheck CI and CD → Run workflow → main**. Confirm the ECR and EC2 steps both ran. Use the current EC2 public IPv4 from the network allowed in the stack and check both endpoints against your Git commit.

```powershell
$ip = Read-Host "EC2 public IPv4"
npm.cmd run smoke -- "http://$ip" (git rev-parse HEAD) ec2
```

The app listens on port 3000 inside the container. The GitHub runner uses loopback port 18080. The dedicated EC2 host uses HTTP port 80 and allows your chosen /32 only. The AWS role trusts the exact main-branch identity. No SSH key or permanent AWS access key belongs in this project.
