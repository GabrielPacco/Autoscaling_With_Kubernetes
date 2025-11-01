import * as pulumi from "@pulumi/pulumi";
import * as aws from "@pulumi/aws";

export interface ECRResources {
    backendRepo: aws.ecr.Repository;
    frontendRepo: aws.ecr.Repository;
}

/**
 * Creates ECR repositories for backend and frontend Docker images
 *
 * @param stackName - Stack name prefix
 * @returns ECR repositories
 */
export function createECRRepositories(stackName: string): ECRResources {
    // Backend repository
    const backendRepo = new aws.ecr.Repository(`${stackName}-backend-repo`, {
        name: `${stackName}-backend`,
        imageScanningConfiguration: {
            scanOnPush: true,
        },
        imageTagMutability: "MUTABLE",
        tags: {
            Name: `${stackName}-backend-repo`,
            Application: "backend",
        },
    });

    // Lifecycle policy to keep only last 10 images
    new aws.ecr.LifecyclePolicy(`${stackName}-backend-lifecycle`, {
        repository: backendRepo.name,
        policy: JSON.stringify({
            rules: [
                {
                    rulePriority: 1,
                    description: "Keep last 10 images",
                    selection: {
                        tagStatus: "any",
                        countType: "imageCountMoreThan",
                        countNumber: 10,
                    },
                    action: {
                        type: "expire",
                    },
                },
            ],
        }),
    });

    // Frontend repository
    const frontendRepo = new aws.ecr.Repository(`${stackName}-frontend-repo`, {
        name: `${stackName}-frontend`,
        imageScanningConfiguration: {
            scanOnPush: true,
        },
        imageTagMutability: "MUTABLE",
        tags: {
            Name: `${stackName}-frontend-repo`,
            Application: "frontend",
        },
    });

    new aws.ecr.LifecyclePolicy(`${stackName}-frontend-lifecycle`, {
        repository: frontendRepo.name,
        policy: JSON.stringify({
            rules: [
                {
                    rulePriority: 1,
                    description: "Keep last 10 images",
                    selection: {
                        tagStatus: "any",
                        countType: "imageCountMoreThan",
                        countNumber: 10,
                    },
                    action: {
                        type: "expire",
                    },
                },
            ],
        }),
    });

    return {
        backendRepo,
        frontendRepo,
    };
}
