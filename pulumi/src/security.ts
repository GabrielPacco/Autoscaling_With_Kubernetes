import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { VPCResources } from "./vpc";

export interface SecurityResources {
    // Security Groups
    albSecurityGroup: aws.ec2.SecurityGroup;
    ecsSecurityGroup: aws.ec2.SecurityGroup;
    auroraSecurityGroup: aws.ec2.SecurityGroup;

    // IAM Roles
    ecsTaskExecutionRole: aws.iam.Role;
    ecsTaskRole: aws.iam.Role;

    // Secrets
    jwtSecretParameter: aws.ssm.Parameter;
    dbSecret: aws.secretsmanager.Secret;
    dbSecretVersion: aws.secretsmanager.SecretVersion;
}

/**
 * Creates all security-related resources:
 * - Security Groups for ALB, ECS, Aurora with minimal privilege rules
 * - IAM Roles for ECS task execution and task runtime
 * - AWS Secrets Manager for DB credentials
 * - SSM Parameter Store for JWT secret
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param vpc - VPC resources
 * @returns Security resources
 */
export function createSecurityResources(
    stackName: string,
    config: pulumi.Config,
    vpc: VPCResources
): SecurityResources {
    const dbPassword = config.requireSecret("dbPassword");
    const dbUsername = config.get("dbUsername") || "appuser";
    const jwtSecret = config.requireSecret("jwtSecret");

    // ==================== Security Groups ====================

    // ALB Security Group: Allow HTTP/HTTPS from internet
    const albSecurityGroup = new aws.ec2.SecurityGroup(`${stackName}-alb-sg`, {
        vpcId: vpc.vpcId,
        description: "Security group for Application Load Balancer",
        ingress: [
            {
                protocol: "tcp",
                fromPort: 80,
                toPort: 80,
                cidrBlocks: ["0.0.0.0/0"],
                description: "Allow HTTP from internet",
            },
            {
                protocol: "tcp",
                fromPort: 443,
                toPort: 443,
                cidrBlocks: ["0.0.0.0/0"],
                description: "Allow HTTPS from internet",
            },
        ],
        egress: [
            {
                protocol: "-1",
                fromPort: 0,
                toPort: 0,
                cidrBlocks: ["0.0.0.0/0"],
                description: "Allow all outbound",
            },
        ],
        tags: {
            Name: `${stackName}-alb-sg`,
        },
    });

    // ECS Security Group: Allow traffic from ALB only
    const ecsSecurityGroup = new aws.ec2.SecurityGroup(`${stackName}-ecs-sg`, {
        vpcId: vpc.vpcId,
        description: "Security group for ECS Fargate tasks",
        egress: [
            {
                protocol: "-1",
                fromPort: 0,
                toPort: 0,
                cidrBlocks: ["0.0.0.0/0"],
                description: "Allow all outbound",
            },
        ],
        tags: {
            Name: `${stackName}-ecs-sg`,
        },
    });

    // Allow ALB to reach ECS tasks on container port (8000)
    new aws.ec2.SecurityGroupRule(`${stackName}-ecs-ingress-from-alb`, {
        type: "ingress",
        fromPort: 8000,
        toPort: 8000,
        protocol: "tcp",
        securityGroupId: ecsSecurityGroup.id,
        sourceSecurityGroupId: albSecurityGroup.id,
        description: "Allow ALB to reach backend on port 8000",
    });

    // Aurora Security Group: Allow traffic from ECS only
    const auroraSecurityGroup = new aws.ec2.SecurityGroup(`${stackName}-aurora-sg`, {
        vpcId: vpc.vpcId,
        description: "Security group for Aurora PostgreSQL cluster",
        egress: [
            {
                protocol: "-1",
                fromPort: 0,
                toPort: 0,
                cidrBlocks: ["0.0.0.0/0"],
                description: "Allow all outbound",
            },
        ],
        tags: {
            Name: `${stackName}-aurora-sg`,
        },
    });

    // Allow ECS to reach Aurora on PostgreSQL port
    new aws.ec2.SecurityGroupRule(`${stackName}-aurora-ingress-from-ecs`, {
        type: "ingress",
        fromPort: 5432,
        toPort: 5432,
        protocol: "tcp",
        securityGroupId: auroraSecurityGroup.id,
        sourceSecurityGroupId: ecsSecurityGroup.id,
        description: "Allow ECS tasks to reach Aurora",
    });

    // ==================== IAM Roles ====================

    // ECS Task Execution Role: Used by ECS agent to pull images, write logs, read secrets
    const ecsTaskExecutionRole = new aws.iam.Role(`${stackName}-ecs-exec-role`, {
        assumeRolePolicy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Principal: {
                        Service: "ecs-tasks.amazonaws.com",
                    },
                    Action: "sts:AssumeRole",
                },
            ],
        }),
        tags: {
            Name: `${stackName}-ecs-exec-role`,
        },
    });

    // Attach managed policy for ECS task execution
    new aws.iam.RolePolicyAttachment(`${stackName}-ecs-exec-policy`, {
        role: ecsTaskExecutionRole.name,
        policyArn: "arn:aws:iam::aws:policy/service-role/AmazonECSTaskExecutionRolePolicy",
    });

    // Custom policy for reading secrets and SSM parameters
    const secretsPolicy = new aws.iam.Policy(`${stackName}-secrets-policy`, {
        policy: pulumi.all([config.requireSecret("dbPassword"), config.requireSecret("jwtSecret")]).apply(([_, __]) =>
            JSON.stringify({
                Version: "2012-10-17",
                Statement: [
                    {
                        Effect: "Allow",
                        Action: [
                            "secretsmanager:GetSecretValue",
                            "ssm:GetParameter",
                            "ssm:GetParameters",
                        ],
                        Resource: [
                            `arn:aws:secretsmanager:*:*:secret:${stackName}-*`,
                            `arn:aws:ssm:*:*:parameter/${stackName}/*`,
                        ],
                    },
                ],
            })
        ),
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-exec-secrets-attach`, {
        role: ecsTaskExecutionRole.name,
        policyArn: secretsPolicy.arn,
    });

    // ECS Task Role: Used by application running in the container
    const ecsTaskRole = new aws.iam.Role(`${stackName}-ecs-task-role`, {
        assumeRolePolicy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Principal: {
                        Service: "ecs-tasks.amazonaws.com",
                    },
                    Action: "sts:AssumeRole",
                },
            ],
        }),
        tags: {
            Name: `${stackName}-ecs-task-role`,
        },
    });

    // Minimal permissions for task (e.g., CloudWatch Logs for custom logging)
    const taskPolicy = new aws.iam.Policy(`${stackName}-task-policy`, {
        policy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Action: [
                        "logs:CreateLogStream",
                        "logs:PutLogEvents",
                    ],
                    Resource: `arn:aws:logs:*:*:log-group:/aws/ecs/${stackName}-*`,
                },
            ],
        }),
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-task-policy-attach`, {
        role: ecsTaskRole.name,
        policyArn: taskPolicy.arn,
    });

    // ==================== Secrets & Parameters ====================

    // SSM Parameter Store for JWT Secret
    const jwtSecretParameter = new aws.ssm.Parameter(`${stackName}-jwt-secret`, {
        name: `/${stackName}/media-jobs/jwt-secret`,
        type: "SecureString",
        value: jwtSecret,
        description: "JWT secret key for authentication",
        tags: {
            Name: `${stackName}-jwt-secret`,
        },
    });

    // Secrets Manager for Aurora credentials
    const dbSecret = new aws.secretsmanager.Secret(`${stackName}-db-secret`, {
        name: `${stackName}-media-jobs-db-secret`,
        description: "Aurora PostgreSQL master credentials",
        tags: {
            Name: `${stackName}-db-secret`,
        },
    });

    const dbSecretVersion = new aws.secretsmanager.SecretVersion(`${stackName}-db-secret-version`, {
        secretId: dbSecret.id,
        secretString: pulumi.jsonStringify({
            username: dbUsername,
            password: dbPassword,
        }),
    });

    return {
        albSecurityGroup,
        ecsSecurityGroup,
        auroraSecurityGroup,
        ecsTaskExecutionRole,
        ecsTaskRole,
        jwtSecretParameter,
        dbSecret,
        dbSecretVersion,
    };
}
