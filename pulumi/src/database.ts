import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { VPCResources } from "./vpc";
import { SecurityResources } from "./security";

export interface DatabaseResources {
    cluster: aws.rds.Cluster;
    instance: aws.rds.ClusterInstance;
    subnetGroup: aws.rds.SubnetGroup;
    endpoint: pulumi.Output<string>;
    dbName: string;
    secretArn: pulumi.Output<string>;
}

/**
 * Creates Aurora PostgreSQL Serverless v2 cluster
 *
 * Features:
 * - Serverless v2 with configurable min/max ACUs
 * - Deployed in private subnets
 * - Security group allows only ECS task traffic
 * - Credentials stored in Secrets Manager
 * - Automated backups with 7-day retention
 * - Pool pre-ping enabled for connection health
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param vpc - VPC resources
 * @param security - Security resources
 * @returns Database resources
 */
export function createAuroraCluster(
    stackName: string,
    config: pulumi.Config,
    vpc: VPCResources,
    security: SecurityResources
): DatabaseResources {
    const dbName = config.get("dbName") || "appdb";
    const dbUsername = config.get("dbUsername") || "appuser";
    const auroraMinACU = config.getNumber("auroraMinACU") || 0.5;
    const auroraMaxACU = config.getNumber("auroraMaxACU") || 4;

    // DB Subnet Group (private subnets)
    const subnetGroup = new aws.rds.SubnetGroup(`${stackName}-aurora-subnet-group`, {
        name: `${stackName}-aurora-subnets`,
        subnetIds: vpc.privateSubnetIds,
        tags: {
            Name: `${stackName}-aurora-subnet-group`,
        },
    });

    // Aurora Cluster Parameter Group for PostgreSQL 15
    const clusterParameterGroup = new aws.rds.ClusterParameterGroup(`${stackName}-aurora-cluster-params`, {
        name: `${stackName}-aurora-cluster-params`,
        family: "aurora-postgresql15",
        description: "Custom parameter group for Aurora PostgreSQL 15",
        parameters: [
            {
                name: "log_statement",
                value: "all",
                applyMethod: "pending-reboot",
            },
            {
                name: "log_min_duration_statement",
                value: "1000", // Log queries slower than 1s
                applyMethod: "pending-reboot",
            },
        ],
        tags: {
            Name: `${stackName}-aurora-cluster-params`,
        },
    });

    // Aurora DB Parameter Group (instance-level)
    const dbParameterGroup = new aws.rds.ParameterGroup(`${stackName}-aurora-db-params`, {
        name: `${stackName}-aurora-db-params`,
        family: "aurora-postgresql15",
        description: "Custom DB parameter group for Aurora PostgreSQL 15",
        parameters: [
            {
                name: "shared_preload_libraries",
                value: "pg_stat_statements",
            },
        ],
        tags: {
            Name: `${stackName}-aurora-db-params`,
        },
    });

    // Aurora Serverless v2 Cluster
    const cluster = new aws.rds.Cluster(`${stackName}-aurora-cluster`, {
        clusterIdentifier: `${stackName}-aurora`,
        engine: "aurora-postgresql",
        engineMode: "provisioned",
        engineVersion: "15.4",
        databaseName: dbName,
        masterUsername: dbUsername,
        masterPassword: security.dbSecretVersion.secretString.apply((s) => JSON.parse(s).password),
        dbSubnetGroupName: subnetGroup.name,
        vpcSecurityGroupIds: [security.auroraSecurityGroup.id],
        dbClusterParameterGroupName: clusterParameterGroup.name,
        backupRetentionPeriod: 7,
        preferredBackupWindow: "03:00-04:00",
        preferredMaintenanceWindow: "sun:04:00-sun:05:00",
        skipFinalSnapshot: false,
        finalSnapshotIdentifier: pulumi.interpolate`${stackName}-aurora-final-snapshot-${Date.now()}`,
        enabledCloudwatchLogsExports: ["postgresql"],
        storageEncrypted: true,
        serverlessv2ScalingConfiguration: {
            minCapacity: auroraMinACU,
            maxCapacity: auroraMaxACU,
        },
        tags: {
            Name: `${stackName}-aurora-cluster`,
            Environment: stackName,
        },
    });

    // Aurora Serverless v2 Instance
    const instance = new aws.rds.ClusterInstance(`${stackName}-aurora-instance`, {
        identifier: `${stackName}-aurora-instance-1`,
        clusterIdentifier: cluster.id,
        instanceClass: "db.serverless",
        engine: "aurora-postgresql",
        engineVersion: cluster.engineVersion,
        dbParameterGroupName: dbParameterGroup.name,
        publiclyAccessible: false,
        tags: {
            Name: `${stackName}-aurora-instance-1`,
        },
    });

    return {
        cluster,
        instance,
        subnetGroup,
        endpoint: cluster.endpoint,
        dbName,
        secretArn: security.dbSecret.arn,
    };
}
