.PHONY: install preview up destroy logs-backend build-images push-images invalidate-cf

STACK ?= dev
PULUMI_DIR = pulumi
APP_DIR = app
REGION ?= us-east-1

install:
	cd $(PULUMI_DIR) && npm install

preview:
	cd $(PULUMI_DIR) && pulumi preview

up:
	cd $(PULUMI_DIR) && pulumi up

destroy:
	cd $(PULUMI_DIR) && pulumi destroy

refresh:
	cd $(PULUMI_DIR) && pulumi refresh

outputs:
	cd $(PULUMI_DIR) && pulumi stack output --json

logs-backend:
	@echo "Fetching backend ECS task logs..."
	@LOG_GROUP=$$(cd $(PULUMI_DIR) && pulumi stack output backendLogGroup); \
	aws logs tail $$LOG_GROUP --follow --region $(REGION)

build-images:
	@echo "Building backend image..."
	docker build -t media-jobs-backend:latest $(APP_DIR)/backend
	@echo "Building frontend image..."
	docker build -t media-jobs-frontend:latest $(APP_DIR)/frontend

push-images: build-images
	@echo "Pushing images to ECR..."
	./scripts/build_and_push.sh $(STACK) backend
	./scripts/build_and_push.sh $(STACK) frontend

invalidate-cf:
	@echo "Invalidating CloudFront distribution..."
	@CF_ID=$$(cd $(PULUMI_DIR) && pulumi stack output cloudFrontDistributionId); \
	./scripts/invalidate_cf.sh $$CF_ID

seed-db:
	@echo "Seeding database..."
	@DB_URL=$$(cd $(PULUMI_DIR) && pulumi stack output databaseUrl); \
	DATABASE_URL=$$DB_URL python scripts/seed_db.py

alb-url:
	@cd $(PULUMI_DIR) && pulumi stack output albUrl

cf-url:
	@cd $(PULUMI_DIR) && pulumi stack output cloudFrontUrl

test-health:
	@echo "Testing backend health endpoint..."
	@ALB_URL=$$(cd $(PULUMI_DIR) && pulumi stack output albUrl); \
	curl -i $$ALB_URL/health

watch-tasks:
	@echo "Watching ECS task count..."
	@CLUSTER=$$(cd $(PULUMI_DIR) && pulumi stack output ecsClusterName); \
	watch -n 5 "aws ecs describe-services --cluster $$CLUSTER --services $${STACK}-backend-svc --query 'services[0].[runningCount,desiredCount]' --output table"

dashboard-url:
	@echo "CloudWatch Dashboard URL:"
	@echo "https://console.aws.amazon.com/cloudwatch/home?region=$(REGION)#dashboards:name=$${STACK}-media-jobs-dashboard"
