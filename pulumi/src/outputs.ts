import * as pulumi from "@pulumi/pulumi";

interface OutputResources {
    vpc: any;
    security: any;
    logs: any;
    ecr: any;
    database: any;
    alb: any;
    ecsBackend: any;
    frontend: any;
    dns: any;
    observability: any;
    stackName: string;
    region: string;
}

/**
 * Exports Pulumi stack outputs for easy access
 *
 * @param resources - All infrastructure resources
 */
export function exportOutputs(resources: OutputResources): void {
    const {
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
    } = resources;

    // VPC
    pulumi.export("vpcId", vpc.vpcId);
    pulumi.export("publicSubnetIds", vpc.publicSubnetIds);
    pulumi.export("privateSubnetIds", vpc.privateSubnetIds);

    // ECR
    pulumi.export("backendRepoUrl", ecr.backendRepo.repositoryUrl);
    pulumi.export("frontendRepoUrl", ecr.frontendRepo.repositoryUrl);

    // Database
    pulumi.export("databaseEndpoint", database.endpoint);
    pulumi.export("databaseName", database.dbName);
    pulumi.export("databaseSecretArn", database.secretArn);
    pulumi.export("databaseUrl", pulumi.interpolate`postgresql://${security.dbSecretVersion.secretString.apply(
        (s: string) => {
            const parsed = JSON.parse(s);
            return `${parsed.username}:${parsed.password}@${database.endpoint}:5432/${database.dbName}`;
        }
    )}`);

    // ALB
    pulumi.export("albDnsName", alb.alb.dnsName);
    pulumi.export("albArn", alb.alb.arn);
    pulumi.export("albUrl", pulumi.interpolate`http://${alb.alb.dnsName}`);
    pulumi.export("backendTargetGroupArn", alb.backendTargetGroup.arn);

    // ECS
    pulumi.export("ecsClusterName", ecsBackend.cluster.name);
    pulumi.export("ecsServiceName", ecsBackend.service.name);
    pulumi.export("backendLogGroup", logs.backendLogGroup.name);

    // Frontend
    pulumi.export("frontendBucketName", frontend.bucket.bucket);
    pulumi.export("cloudFrontDomain", frontend.distribution.domainName);
    pulumi.export("cloudFrontDistributionId", frontend.distribution.id);
    pulumi.export("cloudFrontUrl", pulumi.interpolate`https://${frontend.distribution.domainName}`);

    // DNS (optional)
    if (dns.albRecord) {
        pulumi.export("albDnsRecordName", dns.albRecord.name);
    }
    if (dns.cloudfrontRecord) {
        pulumi.export("cloudfrontDnsRecordName", dns.cloudfrontRecord.name);
    }

    // Observability
    pulumi.export("snsTopicArn", observability.snsTopic.arn);
    pulumi.export("dashboardName", observability.dashboard.dashboardName);
    pulumi.export("dashboardUrl", pulumi.interpolate`https://console.aws.amazon.com/cloudwatch/home?region=${region}#dashboards:name=${observability.dashboard.dashboardName}`);

    // Summary
    pulumi.export("deploymentSummary", {
        stack: stackName,
        region: region,
        albUrl: pulumi.interpolate`http://${alb.alb.dnsName}`,
        frontendUrl: pulumi.interpolate`https://${frontend.distribution.domainName}`,
        dashboardUrl: pulumi.interpolate`https://console.aws.amazon.com/cloudwatch/home?region=${region}#dashboards:name=${observability.dashboard.dashboardName}`,
    });
}
