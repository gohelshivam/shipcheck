# Deploy Shipcheck from GitHub to AWS

The repository is already set up. Keep its Git history and remote. Apply the supplied patch and push the changes from the existing repository as shown in the instructions bundled alongside the project.

## 1 · Check the first run on main

Before the first push, set the GitHub **repository variable** `DEPLOY_ENABLED` to `false` or leave it unset for a test run. Once it is `true`, every new push to main can publish and deploy. If a working Shipcheck stack already exists, reuse its outputs and check the host readiness commands in section 4. Skip creation of a second stack.

Open **Actions → Shipcheck CI and CD → the latest run**. Allow Actions for your repository if needed. The first push tests Node, renders the configuration check, builds the image and probes it with Compose on the runner. With deployment switched off, AWS steps are skipped. The run summary shows the main branch **GitHubSubject**. Copy the complete value, excluding Markdown formatting. It is an identity string, never a bearer token. GitHub may include immutable numeric owner and repository IDs. Use the exact printed value. If you renamed the repository or changed the subject rules, obtain the new value.

**Stop here if the tests fail.** With deployment off, a green run shows that the checks passed. A later deployment run must show the ECR and EC2 steps actually executed.

## 2 · Choose an AWS account and test window

- Use an authorised sandbox and an MFA-protected IAM identity that can manage the stack. Avoid root credentials. A restricted classroom account might need its administrator to create the provider or IAM roles.
- Choose a region, for example Asia Pacific (Mumbai), ap-south-1. Keep EC2, ECR, Systems Manager and CloudFormation in that region. Confirm t3.micro availability in the selected subnet's zone and check your actual charges in [AWS Pricing Calculator](https://calculator.aws/). Do not assume free-tier eligibility.
- The stack requests one x86 t3.micro, a 12 GiB encrypted gp3 root disk, an auto-assigned public IPv4 and private ECR storage. Compute, CPU credits where applicable, public IPv4, disk, registry storage and data transfer can cost money. GitHub-hosted runners can also consume included minutes. Set a billing alert and reserve time for cleanup. An alert warns you when the threshold is reached. Charges can continue.
- Use an existing public subnet and its VPC. Verify a route for 0.0.0.0/0 to an internet gateway, working DNS and network ACLs permitting the connections. A default VPC's public subnet is suitable where available. The stack creates neither a VPC nor a NAT gateway.
- Get the current public IPv4 of the computer/network you'll use for the demo. One way is to open [AWS Check IP](https://checkip.amazonaws.com/) from that network. Append /32. This permits HTTP from a single address. Do not enter your private LAN address, EC2 address, a VPN address you will disconnect from or 0.0.0.0/0.

## 3 · Connect GitHub identity to IAM

In **IAM → Identity providers**, check for **token.actions.githubusercontent.com**. If present, verify it includes the audience **sts.amazonaws.com**. Reuse it without modifying a shared provider. If absent and you have permission, choose **Add provider → OpenID Connect**.

| Field | Exact value |
| --- | --- |
| Provider URL | https://token.actions.githubusercontent.com |
| Audience | sts.amazonaws.com |

The stack creates two separate roles. The GitHub role trusts the exact subject from step 1 and the AWS audience. It can publish to the lab repository and invoke the designated SSM document on this instance. The instance role can connect to SSM and pull from this ECR repository. Registry authorisation and SSM invocation status use account-wide API permissions where necessary. Protect changes to main, workflows, Dockerfile and ops files. Anyone able to run modified code on the trusted branch can affect deployments. Do not use GitHub Environments or a customised subject without reviewing the trust policy.

## 4 · Create one disposable stack

Open **CloudFormation → Create stack → With new resources**. Choose **Template is ready → Upload a template file** and upload **shipcheck-stack.yaml** from the project root. Use a short lowercase stack name such as **shipcheck-lab**. This creates a new EC2 host. A manually created VM needs equivalent host setup, IAM roles and the custom SSM document before this workflow can deploy to it.

| Parameter | What to enter |
| --- | --- |
| GitHubSubject | Exact main branch subject from the first run summary |
| ClientCidr | Your public IPv4 followed by /32 |
| VpcId | Existing VPC from step 2 |
| PublicSubnetId | Public subnet belonging to that VPC |
| UbuntuImage | Keep the Canonical Ubuntu Server 26.04 LTS amd64 parameter |

If the region genuinely lacks the 26.04 parameter, select the provided 24.04 LTS parameter and document why. An access-denied error is a permissions problem. The 26.04 path is `/aws/service/canonical/ubuntu/server/26.04/stable/current/amd64/hvm/ebs-gp3/ami-id`. The stack resolves it at deployment time. If needed, inspect the AMI in EC2 before proceeding.

Review resources, IAM permissions and cost. Acknowledge IAM role creation only after that review and submit. Wait for **CREATE_COMPLETE**. Save the **Outputs** values privately. The security group permits inbound TCP 80 from your /32 only. No inbound 22, 3000, 8080 or Docker daemon port is required. The host makes outbound connections for package installation, SSM and ECR. IMDSv2 is required. This lab uses HTTP for non-sensitive responses only.

### What first boot actually does

Review [bootstrap.sh](../ops/bootstrap.sh) for every installation command. The script updates apt, installs HTTPS and JSON tools, checks SSM Agent, and installs the AWS CLI through snap when needed. It downloads Docker's signing key, scopes trust to the Docker apt repository, installs Docker Engine, CLI, containerd, Buildx and the Compose plugin, then enables Docker on boot. The generated user data writes the Compose file, the deployment script, the ECR URI and the region under /opt/shipcheck. A ready file is written only at the end.

**CREATE_COMPLETE can appear before installation finishes.** In EC2 select the instance, then **Connect → Session Manager → Connect**. This uses IAM and SSM. There is no PEM file. Your operator identity also needs Session Manager access. Run the following on **EC2**.

```bash
sudo cloud-init status --wait
cat /etc/os-release
sudo systemctl is-active docker
sudo docker compose version
sudo test -f /opt/shipcheck/ready && echo "Host ready"
```

The first command waits for boot configuration. Confirm the Ubuntu release, active Docker, a working Compose plugin and the ready marker. A public URL will not respond until the first deployment starts the container.

## 5 · Enable the AWS steps

Open **GitHub repository → Settings → Secrets and variables → Actions**. Create the following **repository** values. Use the actual stack outputs. Do not include brackets, backticks, extra quotes or whitespace.

| GitHub type | Name | Source |
| --- | --- | --- |
| Secret | AWS_ROLE_ARN | AwsRoleArn |
| Secret | EC2_INSTANCE_ID | InstanceId |
| Variable | AWS_REGION | Region |
| Variable | ECR_REPOSITORY | EcrRepository, the name only |
| Variable | DEPLOY_DOCUMENT | DeploymentDocument |
| Variable | DEPLOY_ENABLED | true in lowercase, set last |

Treat the two identifiers as private. Authentication uses short-lived credentials obtained via OpenID Connect. Do not add AWS access keys, Docker passwords or SSH keys. The login password goes to Docker through a pipe. The scripts remove their temporary Docker configuration on exit. Keep the host credentials out of the application.

Open **Actions → Shipcheck CI and CD → Run workflow → main**. Start a **new** run after setting these values. Confirm that AWS credentials, push and deploy steps ran. Once enabled, every push to main follows the same pipeline. Pull requests run checks without deploying.

## 6 · Understand the deployment

1. GitHub checks out the commit, installs locked npm dependencies, runs HTTP tests and a simulated rollback test, validates Compose and checks the generated stack.
2. The release workflow calls ci.yml on main and waits for all its checks. The main branch job then builds a Linux image with the full commit in its label and APP_REVISION. It starts Compose on runner port 18080, verifies both JSON responses and removes the test container. A branch-head check rejects stale runs.
3. A pinned credentials action exchanges the GitHub identity for an AWS session. [publish.sh](../ops/publish.sh) tags the tested image with commit, run ID and attempt, pushes it and asks ECR for its digest. The ECR lifecycle rule retains the ten most recent lab images.
4. [send-command.sh](../ops/send-command.sh) sends the digest and commit to one restricted SSM command document. It waits for completion. The workflow also requires the expected commit and image digest in the success message.
5. [deploy.sh](../ops/deploy.sh) takes a lock, pulls by digest, checks the image revision and applies candidate settings with Compose. The health probe must pass and both live responses must match the requested revision. The greeting must be present and APP_ENV must be ec2. Only then does the candidate replace the known-good .env.
6. A rejected label leaves the running service alone. Failed candidate startup or verification triggers an attempted rollback using the previous settings. A failed first release is removed. Interrupted commands or a failed rollback may need manual recovery. Treat a red run as a failure even if the old service is healthy.

## 7 · Verify from inside and outside

On **EC2**, inspect the actual host and container.

```bash
sudo docker compose --project-directory /opt/shipcheck -f /opt/shipcheck/compose.yaml --env-file /opt/shipcheck/.env ps
sudo docker logs --tail 20 shipcheck-api-1
curl -fsS http://127.0.0.1/health
curl -fsS http://127.0.0.1/api/hello
```

On **your own computer**, use the EC2 console's current public IPv4. The application must be accessible from the authorised IP. Replace the capitalised placeholders before running.

```bash
git rev-parse HEAD
npm run smoke -- http://YOUR_EC2_PUBLIC_IPV4 FULL_MAIN_COMMIT_SHA ec2
```

Open the same URL in the browser using http. Check the environment says ec2 and the revision in both JSON responses matches the full GitHub commit SHA. The server's local check cannot prove that your security group, route and public IP work. Repeat this external check after each push.

## 8 · Troubleshooting

| Symptom | Checks and next action |
| --- | --- |
| Docker client cannot connect | Start the correct daemon or WSL integration. Check `docker context ls` and `docker version`. Avoid changing socket permissions. |
| Address already in use | Use `sudo ss -ltnp` and `docker ps` to identify the listener. Pick another local host port. On EC2 use a clean host if Apache already occupies 80. |
| CloudFormation rollback | Read the first failing Events entry. Check IAM permissions, provider, VPC and subnet pairing, AMI parameter and instance availability. Review and clean up failed stacks. |
| Session Manager unavailable | Check instance role, operator permissions, agent status, DNS and outbound HTTPS. Inspect EC2 system log for boot errors. Wait for startup before retrying. |
| Missing ready marker | On EC2 run `sudo tail -n 80 /var/log/cloud-init-output.log`. Fix the first error. Avoid posting full logs publicly. |
| AWS steps skipped | Check main, the new run's event and the lowercase repository variable DEPLOY_ENABLED. A pull request never deploys. |
| AssumeRoleWithWebIdentity denied | Compare issuer, audience, exact subject including IDs and role ARN. Disable deploy and run main again to print the current subject. Never broaden trust to all repositories. |
| Push denied or registry login fails | Check AWS region, output repository name, account and IAM role. Check the ECR image list and action error. |
| SSM failed or timed out | Inspect Run Command history, stack output instance ID, region, online status, disk space and /opt/shipcheck/ready. Confirm the command has finished before retrying. |
| Public IP fails but localhost works | Check the http URL, current public IPv4, your current /32, security group and subnet route. After a stop/start, refresh the address in EC2. |
| Wrong version | Compare main's SHA, Actions summary, ECR digest and /health. Check for rollback. Use a new run on the current main commit. |
| Low disk space | Inspect `df -h` and `sudo docker system df`. Remove only identified old lab images. Keep the current and previous images for rollback. |

For a code rollback, revert the faulty commit through a reviewed change on main. A new release preserves history. Do not force-push. The workflow deploys **image changes**. The host Compose configuration and deployment script are installed on first boot. If changing ops/compose.ec2.yaml, ops/bootstrap.sh, ops/deploy.sh or ops/stack.template, run `python3 ops/render.py` and commit the regenerated template. Review the changes and create a replacement lab stack before switching outputs. Updating user data alone does not rerun first boot on an existing host. Avoid leaving two stacks running.

## 9 · Control costs and remove the lab

- Between rehearsals set DEPLOY_ENABLED to false, wait for any running command to finish, then stop the EC2 instance if not needed. Stopping the container alone leaves EC2 running. Stopped instances can still incur storage costs. Start before the review, wait for SSM and Docker, refresh the public IP and re-enable deployments. Check the app again.
- After the review save the real evidence and ask whether ongoing access is needed. When finished, disable deployments, verify the correct account, region and lab stack, then delete **only** that stack in CloudFormation. This intentionally deletes the instance, its root disk and **all images in its dedicated ECR repository**. The template uses EmptyOnDelete. Confirm DELETE_COMPLETE and check EC2, EBS, ECR and billing.
- Remove the lab repository secrets and variables. The account-wide GitHub OIDC provider was created separately. Keep shared providers. Remove a lab-only provider only after verifying no other roles rely on it. Keep the source repository for assessment.

## Official references

[Canonical AMI discovery](https://ubuntu.com/aws/docs/aws-how-to/instances/find-ubuntu-images/) · [Docker on Ubuntu](https://docs.docker.com/engine/install/ubuntu/) · [GitHub OIDC on AWS](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws) · [Session Manager](https://docs.aws.amazon.com/systems-manager/latest/userguide/session-manager.html) · [SSM Agent on Ubuntu](https://docs.aws.amazon.com/systems-manager/latest/userguide/agent-install-ubuntu-64-snap.html) · [AWS CLI](https://docs.aws.amazon.com/cli/latest/userguide/getting-started-install.html) · [ECR image push](https://docs.aws.amazon.com/AmazonECR/latest/userguide/docker-push-ecr-image.html) · [EC2 stop and start](https://docs.aws.amazon.com/AWSEC2/latest/UserGuide/Stop_Start.html) · [Public IPv4 pricing](https://aws.amazon.com/vpc/pricing/) · [ECR stack deletion](https://docs.aws.amazon.com/AWSCloudFormation/latest/TemplateReference/aws-resource-ecr-repository.html)
