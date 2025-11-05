import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { VPCResources } from "./vpc";
import { SecurityResources } from "./security";
import { LogResources } from "./logging";
import { ECRResources } from "./ecr";
import { DatabaseResources } from "./database";
import { ALBResources } from "./alb";

export interface ECSBackendResources {
    cluster: aws.ecs.Cluster;
    taskDefinition: aws.ecs.TaskDefinition;
    service: aws.ecs.Service;
    cpuScalingTarget: aws.appautoscaling.Target;
    cpuScalingPolicy: aws.appautoscaling.Policy;
    requestScalingPolicy: aws.appautoscaling.Policy;
}

/**
 * Creates ECS Fargate cluster with autoscaling backend service
 *
 * Features:
 * - Fargate tasks with 512 CPU / 1024 MB memory
 * - Autoscaling based on CPU and RequestCountPerTarget
 * - Container reads secrets from Secrets Manager and SSM
 * - Health checks via ALB target group
 * - CloudWatch Logs integration
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param vpc - VPC resources
 * @param security - Security resources
 * @param logs - Log resources
 * @param ecr - ECR repositories
 * @param database - Database resources
 * @param alb - ALB resources
 * @returns ECS backend resources
 */
export function createBackendECS(
    stackName: string,
    config: pulumi.Config,
    vpc: VPCResources,
    security: SecurityResources,
    logs: LogResources,
    ecr: ECRResources,
    database: DatabaseResources,
    alb: ALBResources
): ECSBackendResources {
    const minTasks = config.getNumber("minTasks") || 1;
    const maxTasks = config.getNumber("maxTasks") || 10;
    const cpuTarget = config.getNumber("cpuTarget") || 60;
    const reqPerTarget = config.getNumber("reqPerTarget") || 700;
    const dbUsername = config.get("dbUsername") || "appuser";

    // ECS Cluster
    const cluster = new aws.ecs.Cluster(`${stackName}-cluster`, {
        name: `${stackName}-cluster`,
        settings: [
            {
                name: "containerInsights",
                value: "enabled",
            },
        ],
        tags: {
            Name: `${stackName}-cluster`,
        },
    });

    // Task Definition
    const taskDefinition = new aws.ecs.TaskDefinition(`${stackName}-backend-task`, {
        family: `${stackName}-backend-task`,
        networkMode: "awsvpc",
        requiresCompatibilities: ["FARGATE"],
        cpu: "512",
        memory: "1024",
        executionRoleArn: security.ecsTaskExecutionRole.arn,
        taskRoleArn: security.ecsTaskRole.arn,
        containerDefinitions: pulumi.all([
            ecr.backendRepo.repositoryUrl,
            database.endpoint,
            database.dbName,
            security.dbSecret.arn,
            security.jwtSecretParameter.arn,
            logs.backendLogGroup.name,
        ]).apply(([repoUrl, dbEndpoint, dbName, dbSecretArn, jwtSecretArn, logGroupName]) =>
            JSON.stringify([
                {
                    name: "backend",
                    image: `${repoUrl}:latest`,
                    essential: true,
                    portMappings: [
                        {
                            containerPort: 8000,
                            protocol: "tcp",
                        },
                    ],
                    environment: [
                        {
                            name: "POSTGRES_HOST",
                            value: dbEndpoint,
                        },
                        {
                            name: "POSTGRES_PORT",
                            value: "5432",
                        },
                        {
                            name: "POSTGRES_DB",
                            value: dbName,
                        },
                        {
                            name: "POSTGRES_USER",
                            value: dbUsername,
                        },
                        {
                            name: "CORS_ORIGINS",
                            value: "http://localhost:5173,http://localhost",
                        },
                        {
                            name: "JWT_EXPIRE_MIN",
                            value: "120",
                        },
                    ],
                    secrets: [
                        {
                            name: "POSTGRES_PASSWORD",
                            valueFrom: `${dbSecretArn}:password::`,
                        },
                        {
                            name: "JWT_SECRET",
                            valueFrom: jwtSecretArn,
                        },
                    ],
                    logConfiguration: {
                        logDriver: "awslogs",
                        options: {
                            "awslogs-group": logGroupName,
                            "awslogs-region": aws.getRegionOutput().name,
                            "awslogs-stream-prefix": "backend",
                        },
                    },
                    healthCheck: {
                        command: ["CMD-SHELL", "curl -f http://localhost:8000/health || exit 1"],
                        interval: 30,
                        timeout: 5,
                        retries: 3,
                        startPeriod: 60,
                    },
                },
            ])
        ),
        tags: {
            Name: `${stackName}-backend-task`,
        },
    });

    // ECS Service
    const service = new aws.ecs.Service(`${stackName}-backend-svc`, {
        name: `${stackName}-backend-svc`,
        cluster: cluster.arn,
        taskDefinition: taskDefinition.arn,
        desiredCount: minTasks,
        launchType: "FARGATE",
        networkConfiguration: {
            subnets: vpc.privateSubnetIds,
            securityGroups: [security.ecsSecurityGroup.id],
            assignPublicIp: false,
        },
        loadBalancers: [
            {
                targetGroupArn: alb.backendTargetGroup.arn,
                containerName: "backend",
                containerPort: 8000,
            },
        ],
        healthCheckGracePeriodSeconds: 120,
        // @ts-ignore - deploymentConfiguration exists in AWS ECS Service
        deploymentConfiguration: {
            maximumPercent: 200,
            minimumHealthyPercent: 100,
        },
        tags: {
            Name: `${stackName}-backend-svc`,
        },
    }, { dependsOn: [alb.httpListener] });

    // Application Auto Scaling Target
    const cpuScalingTarget = new aws.appautoscaling.Target(`${stackName}-backend-autoscale-target`, {
        maxCapacity: maxTasks,
        minCapacity: minTasks,
        resourceId: pulumi.interpolate`service/${cluster.name}/${service.name}`,
        scalableDimension: "ecs:service:DesiredCount",
        serviceNamespace: "ecs",
    });

    // Auto Scaling Policy: Target Tracking - CPU
    const cpuScalingPolicy = new aws.appautoscaling.Policy(`${stackName}-backend-cpu-scaling`, {
        name: `${stackName}-backend-cpu-scaling`,
        policyType: "TargetTrackingScaling",
        resourceId: cpuScalingTarget.resourceId,
        scalableDimension: cpuScalingTarget.scalableDimension,
        serviceNamespace: cpuScalingTarget.serviceNamespace,
        targetTrackingScalingPolicyConfiguration: {
            targetValue: cpuTarget,
            predefinedMetricSpecification: {
                predefinedMetricType: "ECSServiceAverageCPUUtilization",
            },
            scaleInCooldown: 180,
            scaleOutCooldown: 60,
        },
    });

    // Auto Scaling Policy: Target Tracking - Request Count Per Target
    const requestScalingPolicy = new aws.appautoscaling.Policy(`${stackName}-backend-request-scaling`, {
        name: `${stackName}-backend-request-scaling`,
        policyType: "TargetTrackingScaling",
        resourceId: cpuScalingTarget.resourceId,
        scalableDimension: cpuScalingTarget.scalableDimension,
        serviceNamespace: cpuScalingTarget.serviceNamespace,
        targetTrackingScalingPolicyConfiguration: {
            targetValue: reqPerTarget,
            predefinedMetricSpecification: {
                predefinedMetricType: "ALBRequestCountPerTarget",
                resourceLabel: pulumi.interpolate`${alb.alb.arnSuffix}/${alb.backendTargetGroup.arnSuffix}`,
            },
            scaleInCooldown: 180,
            scaleOutCooldown: 60,
        },
    });

    return {
        cluster,
        taskDefinition,
        service,
        cpuScalingTarget,
        cpuScalingPolicy,
        requestScalingPolicy,
    };
}
