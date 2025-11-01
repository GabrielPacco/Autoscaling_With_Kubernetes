import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";
import { ECSBackendResources } from "./ecs-backend";
import { ALBResources } from "./alb";
import { DatabaseResources } from "./database";

export interface ObservabilityResources {
    snsTopic: aws.sns.Topic;
    dashboard: aws.cloudwatch.Dashboard;
    alarm5xx: aws.cloudwatch.MetricAlarm;
    alarmResponseTime: aws.cloudwatch.MetricAlarm;
    alarmCPU: aws.cloudwatch.MetricAlarm;
    alarmTaskFailures: aws.cloudwatch.MetricAlarm;
    alarmDBConnections: aws.cloudwatch.MetricAlarm;
}

/**
 * Creates CloudWatch dashboards and alarms for observability
 *
 * Features:
 * - CloudWatch Dashboard with ECS, ALB, Aurora metrics
 * - SNS topic for alarm notifications
 * - Alarms: 5xx errors, high response time, high CPU, task failures, DB connections
 *
 * @param stackName - Stack name prefix
 * @param config - Pulumi configuration
 * @param ecsBackend - ECS backend resources
 * @param alb - ALB resources
 * @param database - Database resources
 * @returns Observability resources
 */
export function createObservability(
    stackName: string,
    config: pulumi.Config,
    ecsBackend: ECSBackendResources,
    alb: ALBResources,
    database: DatabaseResources
): ObservabilityResources {
    const region = aws.getRegionOutput().name;

    // SNS Topic for alarm notifications
    const snsTopic = new aws.sns.Topic(`${stackName}-infra-alerts`, {
        name: `${stackName}-infra-alerts`,
        displayName: `${stackName} Infrastructure Alerts`,
        tags: {
            Name: `${stackName}-infra-alerts`,
        },
    });

    // CloudWatch Dashboard
    const dashboard = new aws.cloudwatch.Dashboard(`${stackName}-dashboard`, {
        dashboardName: `${stackName}-media-jobs-dashboard`,
        dashboardBody: pulumi.all([
            ecsBackend.cluster.name,
            ecsBackend.service.name,
            alb.alb.arnSuffix,
            alb.backendTargetGroup.arnSuffix,
            database.cluster.clusterIdentifier,
            region,
        ]).apply(([clusterName, serviceName, albArn, tgArn, dbCluster, reg]) =>
            JSON.stringify({
                widgets: [
                    // ECS CPU Utilization
                    {
                        type: "metric",
                        x: 0,
                        y: 0,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                ["AWS/ECS", "CPUUtilization", { stat: "Average", label: "CPU Avg" }],
                                ["...", { stat: "p95", label: "CPU p95" }],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "ECS Backend - CPU Utilization",
                            period: 300,
                            yAxis: {
                                left: {
                                    min: 0,
                                    max: 100,
                                },
                            },
                        },
                    },
                    // ECS Memory Utilization
                    {
                        type: "metric",
                        x: 12,
                        y: 0,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                ["AWS/ECS", "MemoryUtilization", { stat: "Average", label: "Memory Avg" }],
                                ["...", { stat: "p95", label: "Memory p95" }],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "ECS Backend - Memory Utilization",
                            period: 300,
                            yAxis: {
                                left: {
                                    min: 0,
                                    max: 100,
                                },
                            },
                        },
                    },
                    // ALB Request Count
                    {
                        type: "metric",
                        x: 0,
                        y: 6,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                ["AWS/ApplicationELB", "RequestCount", { stat: "Sum", label: "Total Requests" }],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "ALB - Request Count",
                            period: 60,
                        },
                    },
                    // ALB Target Response Time
                    {
                        type: "metric",
                        x: 12,
                        y: 6,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                [
                                    "AWS/ApplicationELB",
                                    "TargetResponseTime",
                                    { stat: "Average", label: "Avg" },
                                ],
                                ["...", { stat: "p95", label: "p95" }],
                                ["...", { stat: "p99", label: "p99" }],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "ALB - Target Response Time",
                            period: 300,
                            yAxis: {
                                left: {
                                    min: 0,
                                },
                            },
                        },
                    },
                    // ALB 4xx and 5xx Errors
                    {
                        type: "metric",
                        x: 0,
                        y: 12,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                [
                                    "AWS/ApplicationELB",
                                    "HTTPCode_Target_4XX_Count",
                                    { stat: "Sum", label: "4XX" },
                                ],
                                [
                                    "AWS/ApplicationELB",
                                    "HTTPCode_Target_5XX_Count",
                                    { stat: "Sum", label: "5XX" },
                                ],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "ALB - HTTP Error Codes",
                            period: 300,
                        },
                    },
                    // Aurora Serverless Capacity
                    {
                        type: "metric",
                        x: 12,
                        y: 12,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                [
                                    "AWS/RDS",
                                    "ServerlessDatabaseCapacity",
                                    { stat: "Average", label: "ACUs" },
                                ],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "Aurora Serverless v2 - Capacity (ACUs)",
                            period: 300,
                        },
                    },
                    // Aurora Database Connections
                    {
                        type: "metric",
                        x: 0,
                        y: 18,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                ["AWS/RDS", "DatabaseConnections", { stat: "Average", label: "Connections" }],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "Aurora - Database Connections",
                            period: 300,
                        },
                    },
                    // Aurora Read/Write Latency
                    {
                        type: "metric",
                        x: 12,
                        y: 18,
                        width: 12,
                        height: 6,
                        properties: {
                            metrics: [
                                ["AWS/RDS", "ReadLatency", { stat: "Average", label: "Read Latency" }],
                                ["AWS/RDS", "WriteLatency", { stat: "Average", label: "Write Latency" }],
                            ],
                            view: "timeSeries",
                            stacked: false,
                            region: reg,
                            title: "Aurora - Read/Write Latency",
                            period: 300,
                        },
                    },
                ],
            })
        ),
    });

    // ==================== Alarms ====================

    // Alarm: High 5xx Errors
    const alarm5xx = new aws.cloudwatch.MetricAlarm(`${stackName}-alarm-5xx`, {
        name: `${stackName}-high-5xx-errors`,
        comparisonOperator: "GreaterThanThreshold",
        evaluationPeriods: 2,
        metricName: "HTTPCode_Target_5XX_Count",
        namespace: "AWS/ApplicationELB",
        period: 300,
        statistic: "Sum",
        threshold: 10,
        alarmDescription: "Alert when 5XX errors exceed 10 in 5 minutes",
        alarmActions: [snsTopic.arn],
        dimensions: {
            LoadBalancer: alb.alb.arnSuffix,
        },
        tags: {
            Name: `${stackName}-alarm-5xx`,
        },
    });

    // Alarm: High Target Response Time
    const alarmResponseTime = new aws.cloudwatch.MetricAlarm(`${stackName}-alarm-response-time`, {
        name: `${stackName}-high-target-response-time`,
        comparisonOperator: "GreaterThanThreshold",
        evaluationPeriods: 2,
        metricName: "TargetResponseTime",
        namespace: "AWS/ApplicationELB",
        period: 300,
        extendedStatistic: "p95",
        threshold: 2.0, // 2 seconds
        alarmDescription: "Alert when p95 response time exceeds 2 seconds",
        alarmActions: [snsTopic.arn],
        dimensions: {
            LoadBalancer: alb.alb.arnSuffix,
        },
        tags: {
            Name: `${stackName}-alarm-response-time`,
        },
    });

    // Alarm: High ECS CPU
    const alarmCPU = new aws.cloudwatch.MetricAlarm(`${stackName}-alarm-ecs-cpu`, {
        name: `${stackName}-high-ecs-cpu`,
        comparisonOperator: "GreaterThanThreshold",
        evaluationPeriods: 3,
        metricName: "CPUUtilization",
        namespace: "AWS/ECS",
        period: 600,
        statistic: "Average",
        threshold: 80,
        alarmDescription: "Alert when CPU > 80% for 10 minutes",
        alarmActions: [snsTopic.arn],
        dimensions: {
            ClusterName: ecsBackend.cluster.name,
            ServiceName: ecsBackend.service.name,
        },
        tags: {
            Name: `${stackName}-alarm-ecs-cpu`,
        },
    });

    // Alarm: ECS Task Failures
    const alarmTaskFailures = new aws.cloudwatch.MetricAlarm(`${stackName}-alarm-task-failures`, {
        name: `${stackName}-ecs-task-failures`,
        comparisonOperator: "GreaterThanThreshold",
        evaluationPeriods: 1,
        metricName: "FailedTaskCount",
        namespace: "ECS/ContainerInsights",
        period: 300,
        statistic: "Sum",
        threshold: 0,
        alarmDescription: "Alert on any task failures",
        alarmActions: [snsTopic.arn],
        dimensions: {
            ClusterName: ecsBackend.cluster.name,
            ServiceName: ecsBackend.service.name,
        },
        tags: {
            Name: `${stackName}-alarm-task-failures`,
        },
    });

    // Alarm: High DB Connections (assuming max_connections ~100 for Aurora Serverless)
    const alarmDBConnections = new aws.cloudwatch.MetricAlarm(`${stackName}-alarm-db-connections`, {
        name: `${stackName}-high-db-connections`,
        comparisonOperator: "GreaterThanThreshold",
        evaluationPeriods: 2,
        metricName: "DatabaseConnections",
        namespace: "AWS/RDS",
        period: 300,
        statistic: "Average",
        threshold: 80, // Adjust based on actual max_connections
        alarmDescription: "Alert when DB connections exceed 80",
        alarmActions: [snsTopic.arn],
        dimensions: {
            DBClusterIdentifier: database.cluster.clusterIdentifier,
        },
        tags: {
            Name: `${stackName}-alarm-db-connections`,
        },
    });

    return {
        snsTopic,
        dashboard,
        alarm5xx,
        alarmResponseTime,
        alarmCPU,
        alarmTaskFailures,
        alarmDBConnections,
    };
}
