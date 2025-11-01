import * as pulumi from "@pulumi/pulumi";
import { createVPC } from "./vpc";
import { createSecurityResources } from "./security";
import { createLogGroups } from "./logging";
import { createECRRepositories } from "./ecr";
import { createAuroraCluster } from "./database";
import { createALB } from "./alb";
import { createBackendECS } from "./ecs-backend";
import { createFrontendHosting } from "./s3-cloudfront";
import { createDNSRecords } from "./dns";
import { createObservability } from "./observability";
import { exportOutputs } from "./outputs";

/**
 * Media Jobs - AWS Autoscaling Infrastructure
 *
 * Main orchestration file that creates:
 * - VPC with public/private subnets across 2 AZs
 * - Aurora PostgreSQL Serverless v2
 * - ECS Fargate cluster with autoscaling backend
 * - Application Load Balancer
 * - S3 + CloudFront for frontend static hosting
 * - CloudWatch logs, dashboards, and alarms
 * - Optional Route53 DNS records
 */

async function main() {
    const config = new pulumi.Config();
    const awsConfig = new pulumi.Config("aws");

    // Get configuration values
    const projectName = config.require("projectName");
    const environment = config.get("environment") || "dev";
    const region = awsConfig.require("region");

    const stackName = `${environment}-${projectName}`;

    pulumi.log.info(`Deploying ${stackName} in ${region}...`);

    // 1. Create VPC and networking
    pulumi.log.info("Creating VPC and networking...");
    const vpc = createVPC(stackName, config);

    // 2. Create security resources (IAM roles, security groups, secrets)
    pulumi.log.info("Creating security resources...");
    const security = createSecurityResources(stackName, config, vpc);

    // 3. Create CloudWatch log groups
    pulumi.log.info("Creating CloudWatch log groups...");
    const logs = createLogGroups(stackName, config);

    // 4. Create ECR repositories
    pulumi.log.info("Creating ECR repositories...");
    const ecr = createECRRepositories(stackName);

    // 5. Create Aurora Serverless v2 cluster
    pulumi.log.info("Creating Aurora Serverless v2 cluster...");
    const database = createAuroraCluster(stackName, config, vpc, security);

    // 6. Create Application Load Balancer
    pulumi.log.info("Creating Application Load Balancer...");
    const alb = createALB(stackName, config, vpc, security);

    // 7. Create ECS Fargate backend service with autoscaling
    pulumi.log.info("Creating ECS backend service...");
    const ecsBackend = createBackendECS(
        stackName,
        config,
        vpc,
        security,
        logs,
        ecr,
        database,
        alb
    );

    // 8. Create S3 + CloudFront for frontend hosting
    pulumi.log.info("Creating S3 + CloudFront for frontend...");
    const frontend = createFrontendHosting(stackName, config, ecr);

    // 9. Create DNS records (optional, if domain configured)
    pulumi.log.info("Creating DNS records...");
    const dns = createDNSRecords(stackName, config, alb, frontend);

    // 10. Create observability (dashboards and alarms)
    pulumi.log.info("Creating observability resources...");
    const observability = createObservability(
        stackName,
        config,
        ecsBackend,
        alb,
        database
    );

    // 11. Export stack outputs
    pulumi.log.info("Exporting outputs...");
    exportOutputs({
        vpc,
        security,
        logs,
        ecr,
        database,
        alb,
        ecsBackend,
        frontend,
        dns,
        observability,
        stackName,
        region,
    });

    pulumi.log.info(`✅ ${stackName} deployment complete!`);
}

// Execute main
main().catch((err) => {
    pulumi.log.error(`Deployment failed: ${err.message}`);
    process.exit(1);
});
