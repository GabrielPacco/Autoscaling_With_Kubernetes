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

    // @ts-ignore - Pulumi export types issue
    const pulumiExport = pulumi.export || ((k: string, v: any) => { exports[k] = v; });

    // VPC
    pulumiExport("vpcId", vpc.vpcId);
    pulumiExport("publicSubnetIds", vpc.publicSubnetIds);
    pulumiExport("privateSubnetIds", vpc.privateSubnetIds);

    // ECR
    pulumiExport("backendRepoUrl", ecr.backendRepo.repositoryUrl);
    pulumiExport("frontendRepoUrl", ecr.frontendRepo.repositoryUrl);

    // Database
    pulumiExport("databaseEndpoint", database.endpoint);
    pulumiExport("databaseName", database.dbName);
    pulumiExport("databaseSecretArn", database.secretArn);
    pulumiExport("databaseUrl", pulumi.interpolate`postgresql://${security.dbSecretVersion.secretString.apply(
        (s: string) => {
            const parsed = JSON.parse(s);
            return `${parsed.username}:${parsed.password}@${database.endpoint}:5432/${database.dbName}`;
        }
    )}`);

    // ALB
    pulumiExport("albDnsName", alb.alb.dnsName);
    pulumiExport("albArn", alb.alb.arn);
    pulumiExport("albUrl", pulumi.interpolate`http://${alb.alb.dnsName}`);
    pulumiExport("backendTargetGroupArn", alb.backendTargetGroup.arn);

    // ECS
    pulumiExport("ecsClusterName", ecsBackend.cluster.name);
    pulumiExport("ecsServiceName", ecsBackend.service.name);
    pulumiExport("backendLogGroup", logs.backendLogGroup.name);

    // Frontend
    pulumiExport("frontendBucketName", frontend.bucket.bucket);
    pulumiExport("cloudFrontDomain", frontend.distribution.domainName);
    pulumiExport("cloudFrontDistributionId", frontend.distribution.id);
    pulumiExport("cloudFrontUrl", pulumi.interpolate`https://${frontend.distribution.domainName}`);

    // DNS (optional)
    if (dns.albRecord) {
        pulumiExport("albDnsRecordName", dns.albRecord.name);
    }
    if (dns.cloudfrontRecord) {
        pulumiExport("cloudfrontDnsRecordName", dns.cloudfrontRecord.name);
    }

    // Observability
    pulumiExport("snsTopicArn", observability.snsTopic.arn);
    pulumiExport("dashboardName", observability.dashboard.dashboardName);
    pulumiExport("dashboardUrl", pulumi.interpolate`https://console.aws.amazon.com/cloudwatch/home?region=${region}#dashboards:name=${observability.dashboard.dashboardName}`);

    // Summary
    pulumiExport("deploymentSummary", {
        stack: stackName,
        region: region,
        albUrl: pulumi.interpolate`http://${alb.alb.dnsName}`,
        frontendUrl: pulumi.interpolate`https://${frontend.distribution.domainName}`,
        dashboardUrl: pulumi.interpolate`https://console.aws.amazon.com/cloudwatch/home?region=${region}#dashboards:name=${observability.dashboard.dashboardName}`,
    });
}
