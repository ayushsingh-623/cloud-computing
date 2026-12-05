# AWS Deployment Guide (Docker + ECR + ECS Fargate)

## Prerequisites

- AWS account with IAM permissions for ECR, ECS, ALB, S3, Secrets Manager, and CloudWatch
- Docker installed locally
- MongoDB Atlas cluster connection string

## 1. Create a Private S3 Bucket

1. Create an S3 bucket (e.g., `cloudvault-objects-prod`) with **Block all public access** enabled.
2. Enable default encryption (`SSE-S3` AES-256 or KMS).
3. Apply CORS rules from `infrastructure/aws/s3-cors-policy.json` (replacing `AllowedOrigins` with your production domain).

## 2. Create Least-Privilege IAM Roles

- **ECS Task Role**: Attach `infrastructure/aws/iam-s3-policy.json` scoped strictly to `arn:aws:s3:::<BUCKET>/users/*`. Never bake static `AWS_ACCESS_KEY_ID` or `AWS_SECRET_ACCESS_KEY` into the Docker image.
- **ECS Execution Role**: Grant `AmazonECSTaskExecutionRolePolicy` plus `secretsmanager:GetSecretValue` for `cloudvault/prod`.

## 3. Store Secrets in AWS Secrets Manager

Create a secret named `cloudvault/prod` with keys:
- `MONGODB_URI`
- `JWT_SECRET` (minimum 32 random bytes)
- `UPLOAD_SIGNING_SECRET` (minimum 32 random bytes)

## 4. Build & Push Docker Image to Amazon ECR

```bash
aws ecr create-repository --repository-name cloudvault-api --region ap-south-1

aws ecr get-login-password --region ap-south-1 | \
  docker login --username AWS --password-stdin <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com

docker build -t cloudvault-api:latest .
docker tag cloudvault-api:latest <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/cloudvault-api:latest
docker push <ACCOUNT_ID>.dkr.ecr.ap-south-1.amazonaws.com/cloudvault-api:latest
```

## 5. Deploy to ECS Fargate

1. Create CloudWatch Log Group `/cloudvault/backend` with desired retention (e.g., 30 days).
2. Update placeholders in `infrastructure/aws/ecs-task-definition.json` and register it:
   ```bash
   aws ecs register-task-definition --cli-input-json file://infrastructure/aws/ecs-task-definition.json
   ```
3. Create an Application Load Balancer with HTTPS listener forwarding to a target group on port `3000` with health check path `/api/health`.
4. Create an ECS Fargate service running at least 2 tasks across 2 private subnets attached to the target group.
