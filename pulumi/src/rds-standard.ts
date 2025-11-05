import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { VPCResources } from "./vpc";

export interface RDSResources {
    instance: aws.rds.Instance;
    subnetGroup: aws.rds.SubnetGroup;
    securityGroup: aws.ec2.SecurityGroup;
    endpoint: pulumi.Output<string>;
    dbName: string;
    secretArn: pulumi.Output<string>;
}

/**
 * Creates RDS PostgreSQL standard instance (not Aurora)
 *
 * Features:
 * - PostgreSQL 15.x standard RDS instance
 * - db.t3.micro or db.t3.small for dev
 * - Single-AZ deployment for cost efficiency in dev
 * - Deployed in private subnets
 * - Security group allows only EKS node traffic
 * - Credentials stored in Secrets Manager
 * - Automated backups with 7-day retention
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param vpc - VPC resources
 * @param dbSecret - Database secret from security module
 * @param dbSecretVersion - Database secret version
 * @param eksNodeSecurityGroupId - EKS node security group ID
 * @returns RDS resources
 */
export function createRDSPostgres(
    stackName: string,
    config: pulumi.Config,
    vpc: VPCResources,
    dbSecret: aws.secretsmanager.Secret,
    dbSecretVersion: aws.secretsmanager.SecretVersion,
    eksNodeSecurityGroupId: pulumi.Output<string>
): RDSResources {
    const dbName = config.get("dbName") || "appdb";
    const dbUsername = config.get("dbUsername") || "appuser";
    const dbInstanceClass = config.get("dbInstanceClass") || "db.t3.micro";
    const dbAllocatedStorage = config.getNumber("dbAllocatedStorage") || 20;

    // DB Subnet Group (private subnets)
    const subnetGroup = new aws.rds.SubnetGroup(`${stackName}-rds-subnet-group`, {
        name: `${stackName}-rds-subnets`,
        subnetIds: vpc.privateSubnetIds,
        tags: {
            Name: `${stackName}-rds-subnet-group`,
        },
    });

    // RDS Security Group: Allow traffic from EKS nodes only
    const rdsSecurityGroup = new aws.ec2.SecurityGroup(`${stackName}-rds-sg`, {
        vpcId: vpc.vpcId,
        description: "Security group for RDS PostgreSQL instance",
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
            Name: `${stackName}-rds-sg`,
        },
    });

    // Allow EKS nodes to reach RDS on PostgreSQL port
    new aws.ec2.SecurityGroupRule(`${stackName}-rds-ingress-from-eks`, {
        type: "ingress",
        fromPort: 5432,
        toPort: 5432,
        protocol: "tcp",
        securityGroupId: rdsSecurityGroup.id,
        sourceSecurityGroupId: eksNodeSecurityGroupId,
        description: "Allow EKS nodes to reach RDS",
    });

    // RDS Parameter Group for PostgreSQL 15
    const parameterGroup = new aws.rds.ParameterGroup(`${stackName}-rds-params`, {
        name: `${stackName}-rds-pg15-params`,
        family: "postgres15",
        description: "Custom parameter group for PostgreSQL 15",
        parameters: [
            {
                name: "log_statement",
                value: "all",
            },
            {
                name: "log_min_duration_statement",
                value: "1000", // Log queries slower than 1s
            },
            {
                name: "shared_preload_libraries",
                value: "pg_stat_statements",
            },
        ],
        tags: {
            Name: `${stackName}-rds-params`,
        },
    });

    // RDS PostgreSQL Instance
    const rdsInstance = new aws.rds.Instance(`${stackName}-rds-postgres`, {
        identifier: `${stackName}-postgres`,
        engine: "postgres",
        engineVersion: "15.14",
        instanceClass: dbInstanceClass,
        allocatedStorage: dbAllocatedStorage,
        storageType: "gp3",
        dbName: dbName,
        username: dbUsername,
        password: dbSecretVersion.secretString.apply((s) => JSON.parse(s).password),
        dbSubnetGroupName: subnetGroup.name,
        vpcSecurityGroupIds: [rdsSecurityGroup.id],
        parameterGroupName: parameterGroup.name,
        backupRetentionPeriod: 7,
        backupWindow: "03:00-04:00",
        maintenanceWindow: "sun:04:00-sun:05:00",
        skipFinalSnapshot: false,
        finalSnapshotIdentifier: pulumi.interpolate`${stackName}-postgres-final-snapshot`,
        enabledCloudwatchLogsExports: ["postgresql"],
        storageEncrypted: true,
        publiclyAccessible: false,
        multiAz: false, // Single-AZ for dev
        autoMinorVersionUpgrade: true,
        deletionProtection: false,
        tags: {
            Name: `${stackName}-postgres`,
            Environment: stackName,
        },
    });

    return {
        instance: rdsInstance,
        subnetGroup,
        securityGroup: rdsSecurityGroup,
        endpoint: rdsInstance.endpoint,
        dbName,
        secretArn: dbSecret.arn,
    };
}
