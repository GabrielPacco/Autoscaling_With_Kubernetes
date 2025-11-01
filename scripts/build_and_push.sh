#!/bin/bash

set -e

STACK=${1:-dev}
SERVICE=${2:-backend}

if [ "$SERVICE" != "backend" ] && [ "$SERVICE" != "frontend" ]; then
    echo "Usage: $0 <stack> <backend|frontend>"
    exit 1
fi

echo "Building and pushing $SERVICE for stack $STACK..."

# Get AWS account ID and region
AWS_ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
AWS_REGION=$(aws configure get region || echo "us-east-1")

# ECR repository name
REPO_NAME="${STACK}-media-jobs-${SERVICE}"
ECR_URI="${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com/${REPO_NAME}"

# Login to ECR
echo "Logging in to ECR..."
aws ecr get-login-password --region ${AWS_REGION} | \
    docker login --username AWS --password-stdin ${AWS_ACCOUNT_ID}.dkr.ecr.${AWS_REGION}.amazonaws.com

# Build Docker image
echo "Building Docker image..."
cd "app/${SERVICE}"

if [ "$SERVICE" == "frontend" ]; then
    docker build --build-arg VITE_API_BASE=/api -t ${REPO_NAME}:latest .
else
    docker build -t ${REPO_NAME}:latest .
fi

# Tag image
SHA_SHORT=$(git rev-parse --short HEAD)
docker tag ${REPO_NAME}:latest ${ECR_URI}:latest
docker tag ${REPO_NAME}:latest ${ECR_URI}:${SHA_SHORT}

# Push to ECR
echo "Pushing to ECR..."
docker push ${ECR_URI}:latest
docker push ${ECR_URI}:${SHA_SHORT}

echo "✅ Successfully pushed ${SERVICE} image to ${ECR_URI}"
echo "Tags: latest, ${SHA_SHORT}"
