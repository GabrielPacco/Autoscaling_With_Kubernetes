import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { ECRResources } from "./ecr";

export interface FrontendResources {
    bucket: aws.s3.Bucket;
    bucketPublicAccessBlock: aws.s3.BucketPublicAccessBlock;
    originAccessControl: aws.cloudfront.OriginAccessControl;
    distribution: aws.cloudfront.Distribution;
    bucketPolicy: aws.s3.BucketPolicy;
}

/**
 * Creates S3 bucket and CloudFront distribution for frontend static hosting
 *
 * Features:
 * - Private S3 bucket (no public access)
 * - Origin Access Control (OAC) for CloudFront → S3
 * - Cache policies: HTML low cache, assets (hashed) high cache
 * - HTTPS only (TLS 1.2+)
 * - Gzip and Brotli compression
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param ecr - ECR repositories (for reference)
 * @returns Frontend resources
 */
export function createFrontendHosting(
    stackName: string,
    config: pulumi.Config,
    ecr: ECRResources
): FrontendResources {
    // S3 Bucket for frontend static files
    const bucket = new aws.s3.Bucket(`${stackName}-frontend-bucket`, {
        bucket: `${stackName}-frontend`,
        website: {
            indexDocument: "index.html",
            errorDocument: "index.html", // SPA routing
        },
        tags: {
            Name: `${stackName}-frontend-bucket`,
        },
    });

    // Block public access (CloudFront will access via OAC)
    const bucketPublicAccessBlock = new aws.s3.BucketPublicAccessBlock(`${stackName}-frontend-pab`, {
        bucket: bucket.id,
        blockPublicAcls: true,
        blockPublicPolicy: true,
        ignorePublicAcls: true,
        restrictPublicBuckets: true,
    });

    // CloudFront Origin Access Control (OAC)
    const originAccessControl = new aws.cloudfront.OriginAccessControl(`${stackName}-oac`, {
        name: `${stackName}-oac`,
        description: "OAC for S3 frontend bucket",
        originAccessControlOriginType: "s3",
        signingBehavior: "always",
        signingProtocol: "sigv4",
    });

    // CloudFront Distribution
    const distribution = new aws.cloudfront.Distribution(`${stackName}-cf-dist`, {
        enabled: true,
        isIpv6Enabled: true,
        comment: `${stackName} frontend distribution`,
        defaultRootObject: "index.html",
        origins: [
            {
                domainName: bucket.bucketRegionalDomainName,
                originId: "s3-origin",
                originAccessControlId: originAccessControl.id,
            },
        ],
        defaultCacheBehavior: {
            targetOriginId: "s3-origin",
            viewerProtocolPolicy: "redirect-to-https",
            allowedMethods: ["GET", "HEAD", "OPTIONS"],
            cachedMethods: ["GET", "HEAD"],
            compress: true,
            cachePolicyId: getCachePolicyId("CachingOptimized"), // AWS managed policy
            originRequestPolicyId: getOriginRequestPolicyId("CORS-S3Origin"),
        },
        orderedCacheBehaviors: [
            // Cache static assets aggressively (hashed filenames)
            {
                pathPattern: "/assets/*",
                targetOriginId: "s3-origin",
                viewerProtocolPolicy: "redirect-to-https",
                allowedMethods: ["GET", "HEAD"],
                cachedMethods: ["GET", "HEAD"],
                compress: true,
                cachePolicyId: getCachePolicyId("CachingOptimized"),
                originRequestPolicyId: getOriginRequestPolicyId("CORS-S3Origin"),
            },
            // Minimal cache for index.html (SPA routing)
            {
                pathPattern: "/index.html",
                targetOriginId: "s3-origin",
                viewerProtocolPolicy: "redirect-to-https",
                allowedMethods: ["GET", "HEAD"],
                cachedMethods: ["GET", "HEAD"],
                compress: true,
                cachePolicyId: getCachePolicyId("CachingDisabled"),
                originRequestPolicyId: getOriginRequestPolicyId("CORS-S3Origin"),
            },
        ],
        restrictions: {
            geoRestriction: {
                restrictionType: "none",
            },
        },
        viewerCertificate: {
            cloudfrontDefaultCertificate: true,
        },
        customErrorResponses: [
            {
                errorCode: 404,
                responseCode: 200,
                responsePagePath: "/index.html",
                errorCachingMinTtl: 300,
            },
            {
                errorCode: 403,
                responseCode: 200,
                responsePagePath: "/index.html",
                errorCachingMinTtl: 300,
            },
        ],
        tags: {
            Name: `${stackName}-cf-dist`,
        },
    });

    // S3 Bucket Policy: Allow CloudFront OAC to read objects
    const bucketPolicy = new aws.s3.BucketPolicy(`${stackName}-frontend-policy`, {
        bucket: bucket.id,
        policy: pulumi.all([bucket.arn, distribution.arn]).apply(([bucketArn, distArn]) =>
            JSON.stringify({
                Version: "2012-10-17",
                Statement: [
                    {
                        Sid: "AllowCloudFrontServicePrincipal",
                        Effect: "Allow",
                        Principal: {
                            Service: "cloudfront.amazonaws.com",
                        },
                        Action: "s3:GetObject",
                        Resource: `${bucketArn}/*`,
                        Condition: {
                            StringEquals: {
                                "AWS:SourceArn": distArn,
                            },
                        },
                    },
                ],
            })
        ),
    }, { dependsOn: [bucketPublicAccessBlock] });

    return {
        bucket,
        bucketPublicAccessBlock,
        originAccessControl,
        distribution,
        bucketPolicy,
    };
}

// AWS Managed Cache Policy IDs
function getCachePolicyId(name: string): string {
    const policies: Record<string, string> = {
        "CachingOptimized": "658327ea-f89d-4fab-a63d-7e88639e58f6",
        "CachingDisabled": "4135ea2d-6df8-44a3-9df3-4b5a84be39ad",
        "Elemental-MediaPackage": "08627262-05a9-4f76-9ded-b50ca2e3a84f",
    };
    return policies[name] || policies["CachingOptimized"];
}

// AWS Managed Origin Request Policy IDs
function getOriginRequestPolicyId(name: string): string {
    const policies: Record<string, string> = {
        "CORS-S3Origin": "88a5eaf4-2fd4-4709-b370-b4c650ea3fcf",
        "AllViewer": "216adef6-5c7f-47e4-b989-5492eafa07d3",
    };
    return policies[name] || policies["CORS-S3Origin"];
}
