import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

export interface SecurityEKSResources {
    // Secrets
    jwtSecretParameter: aws.ssm.Parameter;
    dbSecret: aws.secretsmanager.Secret;
    dbSecretVersion: aws.secretsmanager.SecretVersion;

    // IRSA for AWS Load Balancer Controller
    albControllerRole: aws.iam.Role;
    albControllerPolicy: aws.iam.Policy;

    // IRSA for CloudWatch Agent (Container Insights)
    cloudwatchAgentRole: aws.iam.Role;
    cloudwatchAgentPolicy: aws.iam.Policy;
}

/**
 * Creates security resources for EKS:
 * - AWS Secrets Manager for DB credentials
 * - SSM Parameter Store for JWT secret
 * - IRSA roles for AWS Load Balancer Controller
 * - IRSA roles for CloudWatch Container Insights
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param oidcProviderArn - EKS OIDC provider ARN
 * @param oidcProviderUrl - EKS OIDC provider URL
 * @returns Security resources
 */
export function createSecurityEKS(
    stackName: string,
    config: pulumi.Config,
    oidcProviderArn: pulumi.Output<string>,
    oidcProviderUrl: pulumi.Output<string>
): SecurityEKSResources {
    const dbPassword = config.requireSecret("dbPassword");
    const dbUsername = config.get("dbUsername") || "appuser";
    const jwtSecret = config.requireSecret("jwtSecret");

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

    // Secrets Manager for RDS credentials
    const dbSecret = new aws.secretsmanager.Secret(`${stackName}-db-secret`, {
        name: `${stackName}-media-jobs-db-secret`,
        description: "RDS PostgreSQL master credentials",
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

    // ==================== IRSA for AWS Load Balancer Controller ====================

    // IAM policy for AWS Load Balancer Controller
    // Source: https://raw.githubusercontent.com/kubernetes-sigs/aws-load-balancer-controller/v2.6.2/docs/install/iam_policy.json
    const albControllerPolicy = new aws.iam.Policy(`${stackName}-alb-controller-policy`, {
        policy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [
                {
                    Effect: "Allow",
                    Action: [
                        "iam:CreateServiceLinkedRole",
                    ],
                    Resource: "*",
                    Condition: {
                        StringEquals: {
                            "iam:AWSServiceName": "elasticloadbalancing.amazonaws.com",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ec2:DescribeAccountAttributes",
                        "ec2:DescribeAddresses",
                        "ec2:DescribeAvailabilityZones",
                        "ec2:DescribeInternetGateways",
                        "ec2:DescribeVpcs",
                        "ec2:DescribeVpcPeeringConnections",
                        "ec2:DescribeSubnets",
                        "ec2:DescribeSecurityGroups",
                        "ec2:DescribeInstances",
                        "ec2:DescribeNetworkInterfaces",
                        "ec2:DescribeTags",
                        "ec2:GetCoipPoolUsage",
                        "ec2:DescribeCoipPools",
                        "elasticloadbalancing:DescribeLoadBalancers",
                        "elasticloadbalancing:DescribeLoadBalancerAttributes",
                        "elasticloadbalancing:DescribeListeners",
                        "elasticloadbalancing:DescribeListenerCertificates",
                        "elasticloadbalancing:DescribeSSLPolicies",
                        "elasticloadbalancing:DescribeRules",
                        "elasticloadbalancing:DescribeTargetGroups",
                        "elasticloadbalancing:DescribeTargetGroupAttributes",
                        "elasticloadbalancing:DescribeTargetHealth",
                        "elasticloadbalancing:DescribeTags",
                    ],
                    Resource: "*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "cognito-idp:DescribeUserPoolClient",
                        "acm:ListCertificates",
                        "acm:DescribeCertificate",
                        "iam:ListServerCertificates",
                        "iam:GetServerCertificate",
                        "waf-regional:GetWebACL",
                        "waf-regional:GetWebACLForResource",
                        "waf-regional:AssociateWebACL",
                        "waf-regional:DisassociateWebACL",
                        "wafv2:GetWebACL",
                        "wafv2:GetWebACLForResource",
                        "wafv2:AssociateWebACL",
                        "wafv2:DisassociateWebACL",
                        "shield:GetSubscriptionState",
                        "shield:DescribeProtection",
                        "shield:CreateProtection",
                        "shield:DeleteProtection",
                    ],
                    Resource: "*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ec2:AuthorizeSecurityGroupIngress",
                        "ec2:RevokeSecurityGroupIngress",
                    ],
                    Resource: "*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ec2:CreateSecurityGroup",
                    ],
                    Resource: "*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ec2:CreateTags",
                    ],
                    Resource: "arn:aws:ec2:*:*:security-group/*",
                    Condition: {
                        StringEquals: {
                            "ec2:CreateAction": "CreateSecurityGroup",
                        },
                        Null: {
                            "aws:RequestTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ec2:CreateTags",
                        "ec2:DeleteTags",
                    ],
                    Resource: "arn:aws:ec2:*:*:security-group/*",
                    Condition: {
                        Null: {
                            "aws:RequestTag/elbv2.k8s.aws/cluster": "true",
                            "aws:ResourceTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "ec2:AuthorizeSecurityGroupIngress",
                        "ec2:RevokeSecurityGroupIngress",
                        "ec2:DeleteSecurityGroup",
                    ],
                    Resource: "*",
                    Condition: {
                        Null: {
                            "aws:ResourceTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:CreateLoadBalancer",
                        "elasticloadbalancing:CreateTargetGroup",
                    ],
                    Resource: "*",
                    Condition: {
                        Null: {
                            "aws:RequestTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:CreateListener",
                        "elasticloadbalancing:DeleteListener",
                        "elasticloadbalancing:CreateRule",
                        "elasticloadbalancing:DeleteRule",
                    ],
                    Resource: "*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:AddTags",
                        "elasticloadbalancing:RemoveTags",
                    ],
                    Resource: [
                        "arn:aws:elasticloadbalancing:*:*:targetgroup/*/*",
                        "arn:aws:elasticloadbalancing:*:*:loadbalancer/net/*/*",
                        "arn:aws:elasticloadbalancing:*:*:loadbalancer/app/*/*",
                    ],
                    Condition: {
                        Null: {
                            "aws:RequestTag/elbv2.k8s.aws/cluster": "true",
                            "aws:ResourceTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:AddTags",
                        "elasticloadbalancing:RemoveTags",
                    ],
                    Resource: [
                        "arn:aws:elasticloadbalancing:*:*:listener/net/*/*/*",
                        "arn:aws:elasticloadbalancing:*:*:listener/app/*/*/*",
                        "arn:aws:elasticloadbalancing:*:*:listener-rule/net/*/*/*",
                        "arn:aws:elasticloadbalancing:*:*:listener-rule/app/*/*/*",
                    ],
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:ModifyLoadBalancerAttributes",
                        "elasticloadbalancing:SetIpAddressType",
                        "elasticloadbalancing:SetSecurityGroups",
                        "elasticloadbalancing:SetSubnets",
                        "elasticloadbalancing:DeleteLoadBalancer",
                        "elasticloadbalancing:ModifyTargetGroup",
                        "elasticloadbalancing:ModifyTargetGroupAttributes",
                        "elasticloadbalancing:DeleteTargetGroup",
                    ],
                    Resource: "*",
                    Condition: {
                        Null: {
                            "aws:ResourceTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:AddTags",
                    ],
                    Resource: [
                        "arn:aws:elasticloadbalancing:*:*:targetgroup/*/*",
                        "arn:aws:elasticloadbalancing:*:*:loadbalancer/net/*/*",
                        "arn:aws:elasticloadbalancing:*:*:loadbalancer/app/*/*",
                    ],
                    Condition: {
                        StringEquals: {
                            "elasticloadbalancing:CreateAction": [
                                "CreateTargetGroup",
                                "CreateLoadBalancer",
                            ],
                        },
                        Null: {
                            "aws:RequestTag/elbv2.k8s.aws/cluster": "false",
                        },
                    },
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:RegisterTargets",
                        "elasticloadbalancing:DeregisterTargets",
                    ],
                    Resource: "arn:aws:elasticloadbalancing:*:*:targetgroup/*/*",
                },
                {
                    Effect: "Allow",
                    Action: [
                        "elasticloadbalancing:SetWebAcl",
                        "elasticloadbalancing:ModifyListener",
                        "elasticloadbalancing:AddListenerCertificates",
                        "elasticloadbalancing:RemoveListenerCertificates",
                        "elasticloadbalancing:ModifyRule",
                    ],
                    Resource: "*",
                },
            ],
        }),
    });

    // IAM role for AWS Load Balancer Controller using IRSA
    const albControllerRole = new aws.iam.Role(`${stackName}-alb-controller-role`, {
        assumeRolePolicy: pulumi.all([oidcProviderArn, oidcProviderUrl]).apply(([arn, url]) =>
            JSON.stringify({
                Version: "2012-10-17",
                Statement: [
                    {
                        Effect: "Allow",
                        Principal: {
                            Federated: arn,
                        },
                        Action: "sts:AssumeRoleWithWebIdentity",
                        Condition: {
                            StringEquals: {
                                [`${url}:aud`]: "sts.amazonaws.com",
                                [`${url}:sub`]: "system:serviceaccount:kube-system:aws-load-balancer-controller",
                            },
                        },
                    },
                ],
            })
        ),
        tags: {
            Name: `${stackName}-alb-controller-role`,
        },
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-alb-controller-attach`, {
        role: albControllerRole.name,
        policyArn: albControllerPolicy.arn,
    });

    // ==================== IRSA for CloudWatch Agent ====================

    // IAM policy for CloudWatch Agent
    const cloudwatchAgentPolicy = new aws.iam.Policy(`${stackName}-cw-agent-policy`, {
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

    // IAM role for CloudWatch Agent using IRSA
    const cloudwatchAgentRole = new aws.iam.Role(`${stackName}-cw-agent-role`, {
        assumeRolePolicy: pulumi.all([oidcProviderArn, oidcProviderUrl]).apply(([arn, url]) =>
            JSON.stringify({
                Version: "2012-10-17",
                Statement: [
                    {
                        Effect: "Allow",
                        Principal: {
                            Federated: arn,
                        },
                        Action: "sts:AssumeRoleWithWebIdentity",
                        Condition: {
                            StringEquals: {
                                [`${url}:aud`]: "sts.amazonaws.com",
                                [`${url}:sub`]: "system:serviceaccount:amazon-cloudwatch:cloudwatch-agent",
                            },
                        },
                    },
                ],
            })
        ),
        tags: {
            Name: `${stackName}-cw-agent-role`,
        },
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-cw-agent-attach`, {
        role: cloudwatchAgentRole.name,
        policyArn: cloudwatchAgentPolicy.arn,
    });

    return {
        jwtSecretParameter,
        dbSecret,
        dbSecretVersion,
        albControllerRole,
        albControllerPolicy,
        cloudwatchAgentRole,
        cloudwatchAgentPolicy,
    };
}
