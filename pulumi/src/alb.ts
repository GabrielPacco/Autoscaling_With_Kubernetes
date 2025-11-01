import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { VPCResources } from "./vpc";
import { SecurityResources } from "./security";

export interface ALBResources {
    alb: aws.lb.LoadBalancer;
    backendTargetGroup: aws.lb.TargetGroup;
    httpListener: aws.lb.Listener;
    httpsListener?: aws.lb.Listener;
    certificate?: aws.acm.Certificate;
}

/**
 * Creates Application Load Balancer with path-based routing
 *
 * Architecture:
 * - HTTP listener (port 80) redirects to HTTPS
 * - HTTPS listener (port 443) with ACM certificate (if domain configured)
 * - Path-based routing: /api/* → backend target group
 * - Health checks on /health endpoint
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param vpc - VPC resources
 * @param security - Security resources
 * @returns ALB resources
 */
export function createALB(
    stackName: string,
    config: pulumi.Config,
    vpc: VPCResources,
    security: SecurityResources
): ALBResources {
    const albIdleTimeout = config.getNumber("albIdleTimeout") || 60;
    const domainName = config.get("domainName") || "";

    // Application Load Balancer
    const alb = new aws.lb.LoadBalancer(`${stackName}-alb`, {
        name: `${stackName}-alb`,
        internal: false,
        loadBalancerType: "application",
        securityGroups: [security.albSecurityGroup.id],
        subnets: vpc.publicSubnetIds,
        enableDeletionProtection: false,
        enableHttp2: true,
        idleTimeout: albIdleTimeout,
        tags: {
            Name: `${stackName}-alb`,
        },
    });

    // Target Group for backend ECS service
    const backendTargetGroup = new aws.lb.TargetGroup(`${stackName}-backend-tg`, {
        name: `${stackName}-backend-tg`,
        port: 8000,
        protocol: "HTTP",
        targetType: "ip",
        vpcId: vpc.vpcId,
        healthCheck: {
            enabled: true,
            path: "/health",
            protocol: "HTTP",
            matcher: "200",
            interval: 30,
            timeout: 5,
            healthyThreshold: 2,
            unhealthyThreshold: 3,
        },
        deregistrationDelay: 30,
        tags: {
            Name: `${stackName}-backend-tg`,
        },
    });

    // HTTP Listener (redirect to HTTPS if domain configured, otherwise serve HTTP)
    let httpListener: aws.lb.Listener;
    let httpsListener: aws.lb.Listener | undefined;
    let certificate: aws.acm.Certificate | undefined;

    if (domainName) {
        // Create ACM certificate for HTTPS
        certificate = new aws.acm.Certificate(`${stackName}-cert`, {
            domainName: domainName,
            validationMethod: "DNS",
            tags: {
                Name: `${stackName}-cert`,
            },
        });

        // HTTP Listener: Redirect to HTTPS
        httpListener = new aws.lb.Listener(`${stackName}-http-listener`, {
            loadBalancerArn: alb.arn,
            port: 80,
            protocol: "HTTP",
            defaultActions: [
                {
                    type: "redirect",
                    redirect: {
                        port: "443",
                        protocol: "HTTPS",
                        statusCode: "HTTP_301",
                    },
                },
            ],
        });

        // HTTPS Listener: Route to backend
        httpsListener = new aws.lb.Listener(`${stackName}-https-listener`, {
            loadBalancerArn: alb.arn,
            port: 443,
            protocol: "HTTPS",
            certificateArn: certificate.arn,
            defaultActions: [
                {
                    type: "fixed-response",
                    fixedResponse: {
                        contentType: "text/plain",
                        messageBody: "Not Found",
                        statusCode: "404",
                    },
                },
            ],
        });

        // Listener Rule: /api/* → backend target group
        new aws.lb.ListenerRule(`${stackName}-api-rule`, {
            listenerArn: httpsListener.arn,
            priority: 100,
            conditions: [
                {
                    pathPattern: {
                        values: ["/api/*"],
                    },
                },
            ],
            actions: [
                {
                    type: "forward",
                    targetGroupArn: backendTargetGroup.arn,
                },
            ],
        });
    } else {
        // No domain: HTTP only, route directly to backend
        httpListener = new aws.lb.Listener(`${stackName}-http-listener`, {
            loadBalancerArn: alb.arn,
            port: 80,
            protocol: "HTTP",
            defaultActions: [
                {
                    type: "fixed-response",
                    fixedResponse: {
                        contentType: "text/plain",
                        messageBody: "Not Found",
                        statusCode: "404",
                    },
                },
            ],
        });

        // Listener Rule: /api/* → backend target group
        new aws.lb.ListenerRule(`${stackName}-api-rule`, {
            listenerArn: httpListener.arn,
            priority: 100,
            conditions: [
                {
                    pathPattern: {
                        values: ["/api/*"],
                    },
                },
            ],
            actions: [
                {
                    type: "forward",
                    targetGroupArn: backendTargetGroup.arn,
                },
            ],
        });
    }

    return {
        alb,
        backendTargetGroup,
        httpListener,
        httpsListener,
        certificate,
    };
}
