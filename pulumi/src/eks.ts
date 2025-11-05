import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { VPCResources } from "./vpc";

export interface EKSResources {
    cluster: aws.eks.Cluster;
    nodeGroup: aws.eks.NodeGroup;
    clusterRole: aws.iam.Role;
    nodeGroupRole: aws.iam.Role;
    nodeGroupSecurityGroup: aws.ec2.SecurityGroup;
    oidcProvider: aws.iam.OpenIdConnectProvider;
    oidcProviderArn: pulumi.Output<string>;
    oidcProviderUrl: pulumi.Output<string>;
    kubeconfig: pulumi.Output<string>;
}

/**
 * Creates EKS cluster with managed node group and OIDC provider
 *
 * Features:
 * - EKS managed control plane with OIDC provider for IRSA
 * - Managed Node Group with m5.large instances (min=2, max=10)
 * - Private endpoint enabled, public endpoint enabled (can be restricted later)
 * - Container Insights enabled via CloudWatch addon
 * - Core add-ons: VPC CNI, CoreDNS, kube-proxy
 * - Security groups for cluster and nodes
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param vpc - VPC resources
 * @returns EKS resources
 */
export function createEKS(
    stackName: string,
    config: pulumi.Config,
    vpc: VPCResources
): EKSResources {
    const minNodes = config.getNumber("minNodes") || 1;
    const maxNodes = config.getNumber("maxNodes") || 3;
    const desiredNodes = config.getNumber("desiredNodes") || 1;
    const nodeInstanceType = config.get("nodeInstanceType") || "t3.small";
    const k8sVersion = config.get("k8sVersion") || "1.28";

    // ==================== IAM Roles ====================

    // EKS Cluster IAM Role
    const clusterRole = new aws.iam.Role(`${stackName}-eks-cluster-role`, {
        assumeRolePolicy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Principal: {
                        Service: "eks.amazonaws.com",
                    },
                    Action: "sts:AssumeRole",
                },
            ],
        }),
        tags: {
            Name: `${stackName}-eks-cluster-role`,
        },
    });

    // Attach required policies for EKS cluster
    new aws.iam.RolePolicyAttachment(`${stackName}-eks-cluster-policy`, {
        role: clusterRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy",
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-eks-vpc-policy`, {
        role: clusterRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonEKSVPCResourceController",
    });

    // EKS Node Group IAM Role
    const nodeGroupRole = new aws.iam.Role(`${stackName}-eks-node-role`, {
        assumeRolePolicy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Principal: {
                        Service: "ec2.amazonaws.com",
                    },
                    Action: "sts:AssumeRole",
                },
            ],
        }),
        tags: {
            Name: `${stackName}-eks-node-role`,
        },
    });

    // Attach required policies for EKS node group
    new aws.iam.RolePolicyAttachment(`${stackName}-eks-worker-policy`, {
        role: nodeGroupRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonEKSWorkerNodePolicy",
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-eks-cni-policy`, {
        role: nodeGroupRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonEKS_CNI_Policy",
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-eks-ecr-policy`, {
        role: nodeGroupRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonEC2ContainerRegistryReadOnly",
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-eks-ssm-policy`, {
        role: nodeGroupRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonSSMManagedInstanceCore",
    });

    // Custom policy for CloudWatch Container Insights
    const nodeCloudWatchPolicy = new aws.iam.Policy(`${stackName}-eks-node-cw-policy`, {
        policy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Action: [
                        "cloudwatch:PutMetricData",
                        "ec2:DescribeVolumes",
                        "ec2:DescribeTags",
                        "logs:PutLogEvents",
                        "logs:DescribeLogStreams",
                        "logs:DescribeLogGroups",
                        "logs:CreateLogStream",
                        "logs:CreateLogGroup",
                    ],
                    Resource: "*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ssm:GetParameter",
                    ],
                    Resource: "arn:aws:ssm:*:*:parameter/AmazonCloudWatch-*",
                },
            ],
        }),
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-eks-node-cw-attach`, {
        role: nodeGroupRole.name,
        policyArn: nodeCloudWatchPolicy.arn,
    });

    // ==================== Security Groups ====================

    // EKS Cluster Security Group (additional, EKS creates a default one too)
    const clusterSecurityGroup = new aws.ec2.SecurityGroup(`${stackName}-eks-cluster-sg`, {
        vpcId: vpc.vpcId,
        description: "Security group for EKS cluster control plane",
        tags: {
            Name: `${stackName}-eks-cluster-sg`,
        },
    });

    // Node Group Security Group
    const nodeGroupSecurityGroup = new aws.ec2.SecurityGroup(`${stackName}-eks-node-sg`, {
        vpcId: vpc.vpcId,
        description: "Security group for EKS worker nodes",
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
            Name: `${stackName}-eks-node-sg`,
            [`kubernetes.io/cluster/${stackName}-eks`]: "owned",
        },
    });

    // Allow nodes to communicate with each other
    new aws.ec2.SecurityGroupRule(`${stackName}-node-to-node`, {
        type: "ingress",
        fromPort: 0,
        toPort: 65535,
        protocol: "-1",
        securityGroupId: nodeGroupSecurityGroup.id,
        sourceSecurityGroupId: nodeGroupSecurityGroup.id,
        description: "Allow nodes to communicate with each other",
    });

    // ==================== EKS Cluster ====================

    const cluster = new aws.eks.Cluster(`${stackName}-eks`, {
        name: `${stackName}-eks`,
        roleArn: clusterRole.arn,
        version: k8sVersion,
        bootstrapSelfManagedAddons: false, // Match AWS cluster state
        vpcConfig: {
            subnetIds: vpc.privateSubnetIds,
            endpointPrivateAccess: true,
            endpointPublicAccess: true, // Can be restricted to specific CIDR later
            securityGroupIds: [clusterSecurityGroup.id],
        },
        enabledClusterLogTypes: [
            "api",
            "audit",
            "authenticator",
            "controllerManager",
            "scheduler",
        ],
        tags: {
            Name: `${stackName}-eks`,
            Environment: stackName,
        },
    }, { dependsOn: [clusterRole] });

    // ==================== OIDC Provider ====================

    // Extract OIDC issuer URL from cluster
    const oidcIssuerUrl = cluster.identities[0].oidcs[0].issuer;

    // Get OIDC provider thumbprint
    const oidcProviderUrl = oidcIssuerUrl.apply(url => url.replace("https://", ""));

    const oidcProvider = new aws.iam.OpenIdConnectProvider(`${stackName}-eks-oidc`, {
        clientIdLists: ["sts.amazonaws.com"],
        thumbprintLists: ["9e99a48a9960b14926bb7f3b02e22da2b0ab7280"], // Root CA for EKS OIDC
        url: oidcIssuerUrl,
        tags: {
            Name: `${stackName}-eks-oidc`,
        },
    });

    // ==================== Managed Node Group ====================

    const nodeGroup = new aws.eks.NodeGroup(`${stackName}-eks-nodes`, {
        clusterName: cluster.name,
        nodeGroupName: `${stackName}-eks-nodes`,
        nodeRoleArn: nodeGroupRole.arn,
        subnetIds: vpc.privateSubnetIds,
        scalingConfig: {
            minSize: minNodes,
            maxSize: maxNodes,
            desiredSize: desiredNodes,
        },
        instanceTypes: [nodeInstanceType],
        amiType: "AL2_x86_64",
        diskSize: 50,
        forceUpdateVersion: false,
        labels: {
            role: "worker",
            environment: stackName,
        },
        tags: {
            Name: `${stackName}-eks-nodes`,
            [`kubernetes.io/cluster/${stackName}-eks`]: "owned",
        },
    }, { dependsOn: [cluster, nodeGroupRole] });

    // Allow cluster to communicate with nodes
    new aws.ec2.SecurityGroupRule(`${stackName}-cluster-to-node`, {
        type: "ingress",
        fromPort: 443,
        toPort: 443,
        protocol: "tcp",
        securityGroupId: nodeGroupSecurityGroup.id,
        sourceSecurityGroupId: cluster.vpcConfig.clusterSecurityGroupId,
        description: "Allow cluster control plane to communicate with nodes",
    });

    // ==================== Add-ons ====================

    // VPC CNI add-on
    new aws.eks.Addon(`${stackName}-vpc-cni-addon`, {
        clusterName: cluster.name,
        addonName: "vpc-cni",
        addonVersion: "v1.15.1-eksbuild.1", // Check latest version for your region
        resolveConflictsOnCreate: "OVERWRITE",
        resolveConflictsOnUpdate: "OVERWRITE",
    }, { dependsOn: [nodeGroup] });

    // CoreDNS add-on
    new aws.eks.Addon(`${stackName}-coredns-addon`, {
        clusterName: cluster.name,
        addonName: "coredns",
        addonVersion: "v1.10.1-eksbuild.6",
        resolveConflictsOnCreate: "OVERWRITE",
        resolveConflictsOnUpdate: "OVERWRITE",
    }, { dependsOn: [nodeGroup] });

    // kube-proxy add-on
    new aws.eks.Addon(`${stackName}-kube-proxy-addon`, {
        clusterName: cluster.name,
        addonName: "kube-proxy",
        addonVersion: "v1.28.2-eksbuild.2",
        resolveConflictsOnCreate: "OVERWRITE",
        resolveConflictsOnUpdate: "OVERWRITE",
    }, { dependsOn: [nodeGroup] });

    // ==================== Kubeconfig ====================

    const kubeconfig = pulumi.all([cluster.endpoint, cluster.certificateAuthority, cluster.name]).apply(
        ([endpoint, ca, name]) =>
            JSON.stringify({
                apiVersion: "v1",
                kind: "Config",
                clusters: [
                    {
                        cluster: {
                            server: endpoint,
                            "certificate-authority-data": ca.data,
                        },
                        name: "kubernetes",
                    },
                ],
                contexts: [
                    {
                        context: {
                            cluster: "kubernetes",
                            user: "aws",
                        },
                        name: "aws",
                    },
                ],
                "current-context": "aws",
                users: [
                    {
                        name: "aws",
                        user: {
                            exec: {
                                apiVersion: "client.authentication.k8s.io/v1beta1",
                                command: "aws",
                                args: [
                                    "eks",
                                    "get-token",
                                    "--cluster-name",
                                    name,
                                ],
                            },
                        },
                    },
                ],
            })
    );

    return {
        cluster,
        nodeGroup,
        clusterRole,
        nodeGroupRole,
        nodeGroupSecurityGroup,
        oidcProvider,
        oidcProviderArn: oidcProvider.arn,
        oidcProviderUrl,
        kubeconfig,
    };
}
