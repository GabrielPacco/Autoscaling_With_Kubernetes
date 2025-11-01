import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { ALBResources } from "./alb";
import { FrontendResources } from "./s3-cloudfront";

export interface DNSResources {
    albRecord?: aws.route53.Record;
    cloudfrontRecord?: aws.route53.Record;
}

/**
 * Creates Route53 DNS records (optional, if domain configured)
 *
 * If domainName and hostedZoneId are provided:
 * - Creates A/AAAA records for ALB (api subdomain)
 * - Creates A/AAAA records for CloudFront (main domain)
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param alb - ALB resources
 * @param frontend - Frontend resources
 * @returns DNS resources
 */
export function createDNSRecords(
    stackName: string,
    config: pulumi.Config,
    alb: ALBResources,
    frontend: FrontendResources
): DNSResources {
    const domainName = config.get("domainName") || "";
    const hostedZoneId = config.get("hostedZoneId") || "";

    if (!domainName || !hostedZoneId) {
        pulumi.log.info("Skipping DNS record creation (no domainName or hostedZoneId configured)");
        return {};
    }

    // ALB Record: A record with alias to ALB
    const albRecord = new aws.route53.Record(`${stackName}-alb-record`, {
        zoneId: hostedZoneId,
        name: domainName,
        type: "A",
        aliases: [
            {
                name: alb.alb.dnsName,
                zoneId: alb.alb.zoneId,
                evaluateTargetHealth: true,
            },
        ],
    });

    // CloudFront Record: A record with alias to CloudFront
    // Note: Typically you'd use a separate subdomain like www.example.com
    // or use the main domain for CloudFront and api.example.com for ALB
    const cloudfrontRecord = new aws.route53.Record(`${stackName}-cf-record`, {
        zoneId: hostedZoneId,
        name: `www.${domainName}`,
        type: "A",
        aliases: [
            {
                name: frontend.distribution.domainName,
                zoneId: frontend.distribution.hostedZoneId,
                evaluateTargetHealth: false,
            },
        ],
    });

    // AAAA records for IPv6
    new aws.route53.Record(`${stackName}-alb-record-aaaa`, {
        zoneId: hostedZoneId,
        name: domainName,
        type: "AAAA",
        aliases: [
            {
                name: alb.alb.dnsName,
                zoneId: alb.alb.zoneId,
                evaluateTargetHealth: true,
            },
        ],
    });

    new aws.route53.Record(`${stackName}-cf-record-aaaa`, {
        zoneId: hostedZoneId,
        name: `www.${domainName}`,
        type: "AAAA",
        aliases: [
            {
                name: frontend.distribution.domainName,
                zoneId: frontend.distribution.hostedZoneId,
                evaluateTargetHealth: false,
            },
        ],
    });

    return {
        albRecord,
        cloudfrontRecord,
    };
}
