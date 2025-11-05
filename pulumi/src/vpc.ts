import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import * as awsx from "@pulumi/awsx";

export interface VPCResources {
    vpc: awsx.ec2.Vpc;
    publicSubnetIds: any;
    privateSubnetIds: any;
    vpcId: pulumi.Output<string>;
}

/**
 * Creates VPC with public and private subnets across 2 AZs
 *
 * Architecture:
 * - 2 public subnets (for ALB, NAT Gateways) with EKS tags for external LB
 * - 2 private subnets (for EKS nodes, RDS) with EKS tags for internal LB
 * - Internet Gateway for public subnets
 * - NAT Gateway(s) for private subnets egress (configurable 1-2)
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @returns VPC resources
 */
export function createVPC(
    stackName: string,
    config: pulumi.Config
): VPCResources {
    const cidr = config.require("cidr");
    const natGateways = config.getNumber("natGateways") || 1;
    const clusterName = `${stackName}-eks`;

    // Create VPC using AWSX for simplified subnet management
    const vpc = new awsx.ec2.Vpc(`${stackName}-vpc`, {
        cidrBlock: cidr,
        numberOfAvailabilityZones: 2,
        subnetSpecs: [
            {
                type: awsx.ec2.SubnetType.Public,
                name: "public",
                cidrMask: 24,
                tags: {
                    [`kubernetes.io/cluster/${clusterName}`]: "shared",
                    "kubernetes.io/role/elb": "1",
                },
            },
            {
                type: awsx.ec2.SubnetType.Private,
                name: "private",
                cidrMask: 24,
                tags: {
                    [`kubernetes.io/cluster/${clusterName}`]: "shared",
                    "kubernetes.io/role/internal-elb": "1",
                },
            },
        ],
        natGateways: {
            strategy: natGateways === 1
                ? awsx.ec2.NatGatewayStrategy.Single
                : awsx.ec2.NatGatewayStrategy.OnePerAz,
        },
        tags: {
            Name: `${stackName}-vpc`,
            Environment: stackName,
            ManagedBy: "Pulumi",
            [`kubernetes.io/cluster/${clusterName}`]: "shared",
        },
    });

    // Extract subnet IDs for use in other resources
    const publicSubnetIds = vpc.publicSubnetIds;
    const privateSubnetIds = vpc.privateSubnetIds;

    // Tag subnets for better identification
    publicSubnetIds.apply((ids) => {
        ids.forEach((id, index) => {
            new aws.ec2.Tag(`${stackName}-public-subnet-${index}-tag`, {
                resourceId: id,
                key: "Type",
                value: "public",
            });
        });
    });

    privateSubnetIds.apply((ids) => {
        ids.forEach((id, index) => {
            new aws.ec2.Tag(`${stackName}-private-subnet-${index}-tag`, {
                resourceId: id,
                key: "Type",
                value: "private",
            });
        });
    });

    return {
        vpc,
        publicSubnetIds,
        privateSubnetIds,
        vpcId: vpc.vpcId,
    };
}
