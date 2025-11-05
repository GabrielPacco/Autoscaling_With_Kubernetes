import * as pulumi from "@pulumi/pulumi";
import { createVPC } from "./vpc";
import { createEKS } from "./eks";
import { createSecurityEKS } from "./security-eks";
import { createLogGroups } from "./logging";
import { createECRRepositories } from "./ecr";
import { createRDSPostgres } from "./rds-standard";

/**
 * Media Jobs - AWS EKS Infrastructure
 *
 * Main orchestration file that creates:
 * - VPC with public/private subnets across 2 AZs (with EKS tags)
 * - EKS cluster with managed node groups
 * - RDS PostgreSQL standard instance
 * - ECR repositories for container images
 * - IRSA for AWS Load Balancer Controller and CloudWatch Agent
 * - CloudWatch logs and Container Insights
 * - Secrets Manager and SSM Parameter Store for credentials
 *
 * NOTE: Kubernetes resources (Deployments, Services, Ingress, HPA) will be
 * deployed separately via kubectl or Pulumi Kubernetes provider after cluster is ready.
 */

async function main() {
    const config = new pulumi.Config();
    const awsConfig = new pulumi.Config("aws");

    // Get configuration values
    const projectName = config.require("projectName");
    const environment = config.get("environment") || "dev";
    const region = awsConfig.require("region");

    const stackName = `${environment}-${projectName}`;

    pulumi.log.info(`Deploying ${stackName} EKS infrastructure in ${region}...`);

    // 1. Create VPC and networking with EKS tags
    pulumi.log.info("Creating VPC and networking with EKS tags...");
    const vpc = createVPC(stackName, config);

    // 2. Create EKS cluster with OIDC provider
    pulumi.log.info("Creating EKS cluster with managed node group...");
    const eks = createEKS(stackName, config, vpc);

    // 3. Create security resources (secrets, IRSA roles)
    pulumi.log.info("Creating security resources and IRSA roles...");
    const security = createSecurityEKS(
        stackName,
        config,
        eks.oidcProviderArn,
        eks.oidcProviderUrl
    );

    // 4. Create CloudWatch log groups
    pulumi.log.info("Creating CloudWatch log groups...");
    const logs = createLogGroups(stackName, config);

    // 5. Create ECR repositories
    pulumi.log.info("Creating ECR repositories...");
    const ecr = createECRRepositories(stackName);

    // 6. Create RDS PostgreSQL standard instance
    pulumi.log.info("Creating RDS PostgreSQL instance...");
    const database = createRDSPostgres(
        stackName,
        config,
        vpc,
        security.dbSecret,
        security.dbSecretVersion,
        eks.nodeGroupSecurityGroup.id
    );

    // ==================== Exports ====================

    // @ts-ignore - Pulumi export types issue
    const pulumiExport = pulumi.export || ((k: string, v: any) => { exports[k] = v; });

    // VPC
    pulumiExport("vpcId", vpc.vpcId);
    pulumiExport("publicSubnetIds", vpc.publicSubnetIds);
    pulumiExport("privateSubnetIds", vpc.privateSubnetIds);

    // EKS
    pulumiExport("eksClusterName", eks.cluster.name);
    pulumiExport("eksClusterEndpoint", eks.cluster.endpoint);
    pulumiExport("eksClusterArn", eks.cluster.arn);
    pulumiExport("eksClusterVersion", eks.cluster.version);
    pulumiExport("eksOidcProviderArn", eks.oidcProviderArn);
    pulumiExport("eksNodeGroupName", eks.nodeGroup.nodeGroupName);
    pulumiExport("kubeconfig", eks.kubeconfig);

    // ECR
    pulumiExport("backendRepoUrl", ecr.backendRepo.repositoryUrl);
    pulumiExport("frontendRepoUrl", ecr.frontendRepo.repositoryUrl);

    // RDS
    pulumiExport("rdsEndpoint", database.endpoint);
    pulumiExport("rdsDbName", database.dbName);
    pulumiExport("rdsSecretArn", database.secretArn);
    pulumiExport("rdsDatabaseUrl", pulumi.all([
        security.dbSecretVersion.secretString,
        database.endpoint,
        database.dbName
    ]).apply(([secretStr, endpoint, dbName]) => {
        const parsed = JSON.parse(secretStr);
        return `postgresql://${parsed.username}:${parsed.password}@${endpoint}/${dbName}`;
    }));

    // IRSA
    pulumiExport("albControllerRoleArn", security.albControllerRole.arn);
    pulumiExport("cloudwatchAgentRoleArn", security.cloudwatchAgentRole.arn);

    // Logs
    pulumiExport("backendLogGroup", logs.backendLogGroup.name);

    // Summary
    pulumiExport("deploymentSummary", {
        stack: stackName,
        region: region,
        eksCluster: eks.cluster.name,
        rdsEndpoint: database.endpoint,
        backendEcr: ecr.backendRepo.repositoryUrl,
        frontendEcr: ecr.frontendRepo.repositoryUrl,
    });

    // Next steps message
    pulumiExport("nextSteps", pulumi.interpolate`
========================================
EKS Infrastructure Deployment Complete!
========================================

1. Configure kubectl:
   aws eks update-kubeconfig --name ${eks.cluster.name} --region ${region}

2. Verify cluster:
   kubectl get nodes
   kubectl get pods -A

3. Install AWS Load Balancer Controller (using Helm):
   helm repo add eks https://aws.github.io/eks-charts
   helm repo update
   kubectl apply -k "github.com/aws/eks-charts/stable/aws-load-balancer-controller//crds?ref=master"
   helm install aws-load-balancer-controller eks/aws-load-balancer-controller \\
     -n kube-system \\
     --set clusterName=${eks.cluster.name} \\
     --set serviceAccount.create=true \\
     --set serviceAccount.name=aws-load-balancer-controller \\
     --set serviceAccount.annotations."eks\\.amazonaws\\.com/role-arn"=${security.albControllerRole.arn}

4. Install metrics-server:
   kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml

5. Deploy your application workloads (Deployments, Services, Ingress, HPA)

6. Check RDS connectivity from pods using:
   kubectl run psql-test --rm -it --image=postgres:15 -- psql ${pulumi.all([
        security.dbSecretVersion.secretString,
        database.endpoint,
        database.dbName
    ]).apply(([secretStr, endpoint, dbName]) => {
        const parsed = JSON.parse(secretStr);
        return `postgresql://${parsed.username}:${parsed.password}@${endpoint}/${dbName}`;
    })}
`);

    pulumi.log.info(`✅ ${stackName} EKS infrastructure deployment complete!`);
}

// Execute main
main().catch((err) => {
    pulumi.log.error(`Deployment failed: ${err.message}`);
    process.exit(1);
});
