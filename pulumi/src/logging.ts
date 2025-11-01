import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

export interface LogResources {
    backendLogGroup: aws.cloudwatch.LogGroup;
}

/**
 * Creates CloudWatch Log Groups for application logging
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @returns Log resources
 */
export function createLogGroups(
    stackName: string,
    config: pulumi.Config
): LogResources {
    const logRetentionDays = config.getNumber("logRetentionDays") || 14;

    // Backend ECS task logs
    const backendLogGroup = new aws.cloudwatch.LogGroup(`${stackName}-backend-logs`, {
        name: `/aws/ecs/${stackName}-backend-task`,
        retentionInDays: logRetentionDays,
        tags: {
            Name: `${stackName}-backend-logs`,
            Application: "backend",
        },
    });

    return {
        backendLogGroup,
    };
}
