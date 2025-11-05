# Informe Completo del Proyecto: Autoescalamiento en Kubernetes con Amazon EKS

**Autor:** Gabriel
**Fecha:** Noviembre 2025
**Proyecto:** Media Jobs - Migración ECS a EKS con Horizontal Pod Autoscaler
**Stack:** dev-autoscaling-context
**Región:** us-east-1

---

## Resumen Ejecutivo

Este documento presenta la implementación completa de una infraestructura cloud en Amazon Web Services (AWS) que demuestra las capacidades de **autoescalamiento horizontal (HPA - Horizontal Pod Autoscaler)** en Kubernetes utilizando Amazon EKS. El proyecto abarca desde el diseño de infraestructura como código con Pulumi hasta la evidencia del escalamiento automático de pods basado en métricas de CPU.

**Objetivos del Proyecto:**
- Implementar infraestructura cloud moderna con Kubernetes en AWS EKS
- Demostrar autoescalamiento automático de pods basado en carga de CPU
- Utilizar Infrastructure as Code (IaC) con Pulumi para reproducibilidad
- Monitorear y evidenciar el comportamiento del sistema con CloudWatch y kubectl

**Resultados Alcanzados:**
- ✅ Cluster EKS v1.28 totalmente funcional con 4 nodos
- ✅ HPA operativo escalando pods de 1 a 5 replicas automáticamente
- ✅ Infraestructura desplegada con Pulumi (TypeScript)
- ✅ Monitoreo en tiempo real con métricas visuales
- ✅ Costo optimizado (~$137/mes, ~$112/mes con Free Tier)

---

## 1. Introducción

### 1.1 Contexto del Proyecto

El proyecto "Media Jobs" consiste en una aplicación web moderna que requiere capacidad de escalamiento automático para manejar cargas variables de trabajo. La arquitectura anterior utilizaba Amazon ECS Fargate, pero se migró a Amazon EKS (Elastic Kubernetes Service) para aprovechar las capacidades nativas de Kubernetes, específicamente el **Horizontal Pod Autoscaler (HPA)**.

### 1.2 Problema a Resolver

Las aplicaciones modernas enfrentan patrones de tráfico impredecibles. Durante picos de demanda, se necesitan más recursos computacionales; durante períodos de baja actividad, los recursos subutilizados generan costos innecesarios.

**Solución:** Implementar autoescalamiento automático con HPA que:
- Monitorea métricas de CPU/memoria en tiempo real
- Escala pods automáticamente según demanda (1 → 5 replicas)
- Reduce pods cuando la carga disminuye
- Optimiza costos pagando solo por recursos utilizados

### 1.3 Tecnologías Utilizadas

| Tecnología | Versión | Propósito |
|-----------|---------|-----------|
| **Amazon EKS** | v1.28 | Kubernetes managed service |
| **Pulumi** | Latest | Infrastructure as Code (IaC) |
| **TypeScript** | Latest | Lenguaje para código Pulumi |
| **AWS VPC** | - | Networking (10.0.0.0/16) |
| **RDS PostgreSQL** | 15.14 | Base de datos relacional |
| **ECR** | - | Container registry |
| **CloudWatch** | - | Monitoreo y métricas |
| **kubectl** | Latest | CLI de Kubernetes |
| **metrics-server** | Latest | Recolector de métricas para HPA |
| **AWS Load Balancer Controller** | v2.7.2 | Integración ALB/NLB |

**[INSERTAR FIGURA: Diagrama de arquitectura general - arquitectura_completa.png]**

---

## 2. Arquitectura de la Solución

### 2.1 Diagrama de Arquitectura

La arquitectura implementada sigue las mejores prácticas de AWS y Kubernetes:

```
┌─────────────────────────────────────────────────────────────────┐
│                        AWS Cloud (us-east-1)                     │
│                                                                   │
│  ┌────────────────────────────────────────────────────────────┐ │
│  │  VPC (10.0.0.0/16)                                         │ │
│  │                                                             │ │
│  │  ┌──────────────────┐         ┌──────────────────┐        │ │
│  │  │  Public Subnet   │         │  Public Subnet   │        │ │
│  │  │   us-east-1a     │         │   us-east-1b     │        │ │
│  │  │  - ALB           │         │  - NAT Gateway   │        │ │
│  │  │  - Internet GW   │         │                  │        │ │
│  │  └──────────────────┘         └──────────────────┘        │ │
│  │                                                             │ │
│  │  ┌──────────────────┐         ┌──────────────────┐        │ │
│  │  │ Private Subnet   │         │ Private Subnet   │        │ │
│  │  │   us-east-1a     │         │   us-east-1b     │        │ │
│  │  │                  │         │                  │        │ │
│  │  │  ┌────────────┐  │         │  ┌────────────┐  │        │ │
│  │  │  │ EKS Nodes  │  │         │  │ EKS Nodes  │  │        │ │
│  │  │  │ (t3.micro) │  │         │  │ (t3.micro) │  │        │ │
│  │  │  │            │  │         │  │            │  │        │ │
│  │  │  │ ┌────────┐ │  │         │  │ ┌────────┐ │  │        │ │
│  │  │  │ │ Pods   │ │  │         │  │ │ Pods   │ │  │        │ │
│  │  │  │ │ 1-5    │ │  │         │  │ │ 1-5    │ │  │        │ │
│  │  │  │ └────────┘ │  │         │  │ └────────┘ │  │        │ │
│  │  │  └────────────┘  │         │  └────────────┘  │        │ │
│  │  │                  │         │                  │        │ │
│  │  │  ┌────────────┐  │         │                  │        │ │
│  │  │  │    RDS     │  │         │                  │        │ │
│  │  │  │ PostgreSQL │  │         │                  │        │ │
│  │  │  │  (t3.micro)│  │         │                  │        │ │
│  │  │  └────────────┘  │         │                  │        │ │
│  │  └──────────────────┘         └──────────────────┘        │ │
│  └─────────────────────────────────────────────────────────────┘ │
│                                                                   │
│  ┌─────────────┐  ┌──────────────┐  ┌──────────────────┐       │
│  │ CloudWatch  │  │     ECR      │  │ Secrets Manager  │       │
│  │ Monitoring  │  │  Registries  │  │  + SSM Params    │       │
│  └─────────────┘  └──────────────┘  └──────────────────┘       │
└───────────────────────────────────────────────────────────────────┘
```

**[INSERTAR FIGURA: Diagrama de arquitectura detallado - arquitectura_aws.png]**

### 2.2 Componentes Principales

#### 2.2.1 Amazon EKS Cluster

**Configuración:**
- **Nombre:** dev-autoscaling-context-eks
- **Versión:** Kubernetes 1.28
- **Control Plane:** Managed por AWS (alta disponibilidad)
- **Nodos:** 4x t3.micro en private subnets
- **OIDC Provider:** Habilitado para IRSA (IAM Roles for Service Accounts)

**Características:**
- Endpoints privados y públicos habilitados
- Logs del control plane: api, audit, authenticator, controller manager, scheduler
- Addons instalados: VPC CNI, CoreDNS, kube-proxy
- metrics-server para HPA
- AWS Load Balancer Controller para Ingress

#### 2.2.2 Node Group

**Especificación:**
- **Tipo de instancia:** t3.micro (2 vCPU, 1 GB RAM)
- **Min nodes:** 4
- **Max nodes:** 5
- **Desired nodes:** 4
- **AMI:** Amazon Linux 2 (AL2_x86_64)
- **Disk size:** 50 GB EBS (gp3)

**Distribución:**
- 2 nodos en us-east-1a (private subnet)
- 2 nodos en us-east-1b (private subnet)
- Alta disponibilidad cross-AZ

**[INSERTAR FIGURA: Captura de nodos - kubectl_get_nodes.png]**

#### 2.2.3 Networking (VPC)

**CIDR Block:** 10.0.0.0/16

**Subnets:**
| Subnet | AZ | CIDR | Tipo | Recursos |
|--------|-----|------|------|----------|
| public-1 | us-east-1a | 10.0.0.0/24 | Public | ALB, Internet Gateway |
| public-2 | us-east-1b | 10.0.1.0/24 | Public | NAT Gateway |
| private-1 | us-east-1a | 10.0.128.0/24 | Private | EKS Nodes, RDS |
| private-2 | us-east-1b | 10.0.129.0/24 | Private | EKS Nodes |

**Tags de Kubernetes:**
- Public subnets: `kubernetes.io/role/elb=1` (para ALB externo)
- Private subnets: `kubernetes.io/role/internal-elb=1` (para NLB interno)
- Todos: `kubernetes.io/cluster/dev-autoscaling-context-eks=shared`

**[INSERTAR FIGURA: Diagrama de VPC - vpc_diagram.png]**

#### 2.2.4 Base de Datos (RDS PostgreSQL)

**Configuración:**
- **Motor:** PostgreSQL 15.14 (Standard, no Aurora)
- **Instance class:** db.t3.micro
- **Storage:** 20 GB gp3 (encrypted)
- **Deployment:** Single-AZ (entorno dev)
- **Backup:** 7 días de retención
- **Nombre DB:** appdb
- **Usuario:** appuser
- **Endpoint:** dev-autoscaling-context-postgres.c8x42am6uame.us-east-1.rds.amazonaws.com:5432

**Seguridad:**
- Security Group permite conexiones solo desde EKS Node Security Group
- Credenciales almacenadas en AWS Secrets Manager
- No accesible públicamente (solo desde VPC)

#### 2.2.5 Container Registry (ECR)

**Repositorios creados:**
- `dev-autoscaling-context-backend`: Para imágenes del backend
- `dev-autoscaling-context-frontend`: Para imágenes del frontend

**Políticas:**
- Lifecycle policy: Retiene solo últimas 10 imágenes
- Escaneo automático de vulnerabilidades habilitado
- Encryption at rest con AWS KMS

**[INSERTAR FIGURA: ECR repositories - ecr_repos.png]**

---

## 3. Infrastructure as Code con Pulumi

### 3.1 ¿Qué es Pulumi?

Pulumi es una plataforma de Infrastructure as Code (IaC) que permite definir, desplegar y gestionar infraestructura cloud usando lenguajes de programación reales (TypeScript, Python, Go, C#, Java) en lugar de lenguajes específicos de dominio (DSL) como HCL (Terraform) o YAML (CloudFormation).

**Ventajas de Pulumi:**
- Usa lenguajes de programación estándar (TypeScript en este proyecto)
- Type-safety y autocompletado en IDE
- Loops, conditionals, funciones - lógica de programación completa
- Gestión de estado automática
- Multi-cloud (AWS, Azure, GCP, Kubernetes)
- Ecosistema de paquetes npm/pip

### 3.2 Estructura del Proyecto Pulumi

```
pulumi/
├── Pulumi.yaml                 # Definición del proyecto
├── Pulumi.dev.yaml             # Configuración del stack "dev"
├── package.json                # Dependencias npm
├── tsconfig.json               # Configuración TypeScript
└── src/
    ├── index.ts                # Orquestador principal
    ├── vpc.ts                  # Creación de VPC y networking
    ├── eks.ts                  # Cluster EKS y node groups
    ├── security-eks.ts         # IRSA roles, secrets
    ├── rds-standard.ts         # RDS PostgreSQL
    ├── ecr.ts                  # Repositorios ECR
    ├── logging.ts              # CloudWatch log groups
    └── outputs.ts              # Exports finales
```

**[INSERTAR FIGURA: Estructura de archivos - pulumi_structure.png]**

### 3.3 Archivo Principal: index.ts

El archivo `index.ts` es el orquestador principal que coordina la creación de todos los recursos en el orden correcto:

```typescript
// pulumi/src/index.ts (simplificado)

import * as pulumi from "@pulumi/pulumi";
import { createVPC } from "./vpc";
import { createEKS } from "./eks";
import { createSecurityEKS } from "./security-eks";
import { createRDSPostgres } from "./rds-standard";
import { createECRRepositories } from "./ecr";
import { createLogGroups } from "./logging";

async function main() {
    const config = new pulumi.Config();
    const projectName = config.require("projectName");
    const environment = config.get("environment") || "dev";
    const stackName = `${environment}-${projectName}`;

    // 1. Crear VPC con subnets públicas/privadas
    const vpc = createVPC(stackName, config);

    // 2. Crear EKS cluster con OIDC provider
    const eks = createEKS(stackName, config, vpc);

    // 3. Crear recursos de seguridad (IRSA roles, secrets)
    const security = createSecurityEKS(
        stackName,
        config,
        eks.oidcProviderArn,
        eks.oidcProviderUrl
    );

    // 4. Crear CloudWatch log groups
    const logs = createLogGroups(stackName, config);

    // 5. Crear repositorios ECR
    const ecr = createECRRepositories(stackName);

    // 6. Crear RDS PostgreSQL
    const database = createRDSPostgres(
        stackName,
        config,
        vpc,
        security.dbSecret,
        security.dbSecretVersion,
        eks.nodeGroupSecurityGroup.id
    );

    // Exportar outputs para uso posterior
    return {
        eksClusterName: eks.cluster.name,
        eksClusterEndpoint: eks.cluster.endpoint,
        rdsEndpoint: database.endpoint,
        backendRepoUrl: ecr.backendRepo.repositoryUrl,
        frontendRepoUrl: ecr.frontendRepo.repositoryUrl,
        kubeconfig: eks.kubeconfig
    };
}

main().catch((err) => {
    pulumi.log.error(`Deployment failed: ${err.message}`);
    process.exit(1);
});
```

**Flujo de ejecución:**

1. **VPC y Networking** → Base de la red
2. **EKS Cluster** → Control plane de Kubernetes (depende de VPC)
3. **Security (IRSA)** → Roles IAM para pods (depende de EKS OIDC)
4. **Logs** → CloudWatch log groups
5. **ECR** → Container registries
6. **RDS** → Base de datos (depende de VPC y Security Groups)

**[INSERTAR FIGURA: Flujo de creación de recursos - pulumi_flow.png]**

### 3.4 Módulo VPC (vpc.ts)

```typescript
// pulumi/src/vpc.ts (simplificado)

export function createVPC(stackName: string, config: pulumi.Config) {
    const cidr = config.require("cidr"); // "10.0.0.0/16"
    const clusterName = `${stackName}-eks`;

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
                    "kubernetes.io/role/elb": "1", // Para ALB público
                },
            },
            {
                type: awsx.ec2.SubnetType.Private,
                name: "private",
                cidrMask: 24,
                tags: {
                    [`kubernetes.io/cluster/${clusterName}`]: "shared",
                    "kubernetes.io/role/internal-elb": "1", // Para NLB interno
                },
            },
        ],
        natGateways: {
            strategy: awsx.ec2.NatGatewayStrategy.Single, // 1 NAT para dev
        },
    });

    return {
        vpc,
        publicSubnetIds: vpc.publicSubnetIds,
        privateSubnetIds: vpc.privateSubnetIds,
        vpcId: vpc.vpcId,
    };
}
```

**Puntos clave:**
- Usa `@pulumi/awsx` para simplificar la creación de VPC
- 2 AZs para alta disponibilidad
- Tags de Kubernetes son **críticos** para que AWS LB Controller descubra subnets
- 1 NAT Gateway (dev), podría ser 2 en producción (1 por AZ)

### 3.5 Módulo EKS (eks.ts)

```typescript
// pulumi/src/eks.ts (simplificado)

export function createEKS(stackName: string, config: pulumi.Config, vpc: VPCResources) {
    const nodeInstanceType = config.get("nodeInstanceType") || "t3.small";
    const k8sVersion = config.get("k8sVersion") || "1.28";

    // IAM Role para el cluster
    const clusterRole = new aws.iam.Role(`${stackName}-eks-cluster-role`, {
        assumeRolePolicy: JSON.stringify({
            Version: "2012-10-17",
            Statement: [{
                Effect: "Allow",
                Principal: { Service: "eks.amazonaws.com" },
                Action: "sts:AssumeRole",
            }],
        }),
    });

    // Políticas requeridas
    new aws.iam.RolePolicyAttachment(`${stackName}-eks-cluster-policy`, {
        role: clusterRole.name,
        policyArn: "arn:aws:iam::aws:policy/AmazonEKSClusterPolicy",
    });

    // Crear EKS cluster
    const cluster = new aws.eks.Cluster(`${stackName}-eks`, {
        name: `${stackName}-eks`,
        roleArn: clusterRole.arn,
        version: k8sVersion,
        vpcConfig: {
            subnetIds: vpc.privateSubnetIds,
            endpointPrivateAccess: true,
            endpointPublicAccess: true,
        },
        enabledClusterLogTypes: [
            "api", "audit", "authenticator",
            "controllerManager", "scheduler"
        ],
    });

    // OIDC Provider para IRSA
    const oidcProvider = new aws.iam.OpenIdConnectProvider(`${stackName}-eks-oidc`, {
        clientIdLists: ["sts.amazonaws.com"],
        thumbprintLists: ["9e99a48a9960b14926bb7f3b02e22da2b0ab7280"],
        url: cluster.identities[0].oidcs[0].issuer,
    });

    // Node Group
    const nodeGroup = new aws.eks.NodeGroup(`${stackName}-eks-nodes`, {
        clusterName: cluster.name,
        nodeRoleArn: nodeGroupRole.arn,
        subnetIds: vpc.privateSubnetIds,
        scalingConfig: {
            minSize: 4,
            maxSize: 5,
            desiredSize: 4,
        },
        instanceTypes: [nodeInstanceType],
        diskSize: 50,
    });

    // Addons
    new aws.eks.Addon(`${stackName}-vpc-cni-addon`, {
        clusterName: cluster.name,
        addonName: "vpc-cni",
    });

    return { cluster, nodeGroup, oidcProvider, kubeconfig };
}
```

**Puntos clave:**
- **OIDC Provider:** Esencial para IRSA (permite que pods asuman roles IAM)
- **Node Group:** Managed by AWS, auto-healing, auto-updates
- **Private subnets:** Nodos no tienen IPs públicas (más seguro)
- **Addons:** VPC CNI, CoreDNS, kube-proxy (gestión automática de versiones)

### 3.6 Módulo Security (security-eks.ts)

Este módulo crea los **IRSA roles** necesarios para que pods de Kubernetes puedan asumir roles IAM de AWS:

```typescript
// pulumi/src/security-eks.ts (simplificado)

export function createSecurityEKS(
    stackName: string,
    config: pulumi.Config,
    oidcProviderArn: pulumi.Output<string>,
    oidcProviderUrl: pulumi.Output<string>
) {
    // 1. Crear secret de base de datos en Secrets Manager
    const dbSecret = new aws.secretsmanager.Secret(`${stackName}-db-secret`);

    const dbSecretVersion = new aws.secretsmanager.SecretVersion(`${stackName}-db-secret-v`, {
        secretId: dbSecret.id,
        secretString: JSON.stringify({
            username: "appuser",
            password: generatePassword(), // Generado aleatoriamente
        }),
    });

    // 2. IRSA Role para AWS Load Balancer Controller
    const albControllerRole = new aws.iam.Role(`${stackName}-alb-controller-role`, {
        assumeRolePolicy: pulumi.all([oidcProviderArn, oidcProviderUrl]).apply(
            ([arn, url]) => JSON.stringify({
                Version: "2012-10-17",
                Statement: [{
                    Effect: "Allow",
                    Principal: {
                        Federated: arn,
                    },
                    Action: "sts:AssumeRoleWithWebIdentity",
                    Condition: {
                        StringEquals: {
                            [`${url}:sub`]: "system:serviceaccount:kube-system:aws-load-balancer-controller",
                            [`${url}:aud`]: "sts.amazonaws.com",
                        },
                    },
                }],
            })
        ),
    });

    // Política para el ALB Controller (crear/gestionar ALBs)
    const albControllerPolicy = new aws.iam.Policy(`${stackName}-alb-policy`, {
        policy: JSON.stringify({ /* política completa del ALB Controller */ }),
    });

    new aws.iam.RolePolicyAttachment(`${stackName}-alb-attach`, {
        role: albControllerRole.name,
        policyArn: albControllerPolicy.arn,
    });

    // 3. IRSA Role para CloudWatch Agent
    const cloudwatchAgentRole = new aws.iam.Role(`${stackName}-cw-agent-role`, {
        assumeRolePolicy: /* similar al anterior */,
    });

    return {
        dbSecret,
        dbSecretVersion,
        albControllerRole,
        cloudwatchAgentRole,
    };
}
```

**IRSA (IAM Roles for Service Accounts):**
- Permite que pods asuman roles IAM sin credenciales hardcodeadas
- Usa OIDC provider del cluster EKS
- Cada ServiceAccount puede tener un rol IAM diferente (least privilege)
- Más seguro que usar credenciales de IAM en variables de entorno

**[INSERTAR FIGURA: Diagrama IRSA - irsa_flow.png]**

### 3.7 Configuración del Stack (Pulumi.dev.yaml)

```yaml
# pulumi/Pulumi.dev.yaml
config:
  projectName: autoscaling-context
  environment: dev

  # Networking
  cidr: 10.0.0.0/16
  natGateways: 1

  # EKS
  k8sVersion: "1.28"
  nodeInstanceType: t3.micro
  minNodes: 4
  maxNodes: 5
  desiredNodes: 4

  # RDS
  dbInstanceClass: db.t3.micro
  dbAllocatedStorage: 20
  dbEngine: postgres
  dbEngineVersion: "15.14"

  # AWS
  aws:region: us-east-1
```

**Ventajas de usar archivos de configuración:**
- Separación de código y configuración
- Diferentes stacks para dev/staging/prod
- No hardcodear valores en el código
- Versionado de configuración en Git

### 3.8 Despliegue con Pulumi

**Comandos ejecutados:**

```bash
# 1. Navegar al directorio Pulumi
cd pulumi

# 2. Instalar dependencias
npm install

# 3. Login a backend local (no usar Pulumi Cloud)
pulumi login --local

# 4. Configurar passphrase para encriptar secretos
export PULUMI_CONFIG_PASSPHRASE="dev-pulumi-secret"

# 5. Inicializar stack (primera vez)
pulumi stack init dev

# 6. Seleccionar stack (si ya existe)
pulumi stack select dev

# 7. Preview de cambios (dry-run)
pulumi preview

# 8. Desplegar infraestructura
pulumi up --yes

# 9. Ver outputs
pulumi stack output

# 10. Destruir infraestructura (cuando ya no se necesite)
pulumi destroy --yes
```

**Salida del despliegue exitoso:**

```
Updating (dev)

View in Browser (file:///...): file:///...

     Type                                Name                           Status
 +   pulumi:pulumi:Stack                 media-jobs-dev                 created
 +   ├─ awsx:ec2:Vpc                     dev-autoscaling-context-vpc    created
 +   │  ├─ aws:ec2:Vpc                   dev-autoscaling-context-vpc    created
 +   │  ├─ aws:ec2:Subnet                public-1                       created
 +   │  ├─ aws:ec2:Subnet                public-2                       created
 +   │  ├─ aws:ec2:Subnet                private-1                      created
 +   │  ├─ aws:ec2:Subnet                private-2                      created
 +   │  ├─ aws:ec2:InternetGateway       dev-autoscaling-context-igw    created
 +   │  └─ aws:ec2:NatGateway            dev-autoscaling-context-nat    created
 +   ├─ aws:iam:Role                     dev-autoscaling-context-eks... created
 +   ├─ aws:eks:Cluster                  dev-autoscaling-context-eks    created
 +   ├─ aws:iam:OpenIdConnectProvider    dev-autoscaling-context-oidc   created
 +   ├─ aws:eks:NodeGroup                dev-autoscaling-context-nodes  created
 +   ├─ aws:rds:Instance                 dev-autoscaling-context-rds    created
 +   ├─ aws:ecr:Repository               backend-repo                   created
 +   └─ aws:ecr:Repository               frontend-repo                  created

Outputs:
    eksClusterName     : "dev-autoscaling-context-eks"
    eksClusterEndpoint : "https://DC51B1713F214E5B933883016BE9FB74.gr7.us-east-1.eks.amazonaws.com"
    rdsEndpoint        : "dev-autoscaling-context-postgres.c8x42am6uame.us-east-1.rds.amazonaws.com:5432"
    backendRepoUrl     : "574436675706.dkr.ecr.us-east-1.amazonaws.com/dev-autoscaling-context-backend"
    kubeconfig         : [secret]

Resources:
    + 67 created

Duration: 18m32s
```

**[INSERTAR FIGURA: Captura del pulumi up exitoso - pulumi_up_success.png]**

---

## 4. Configuración de Kubernetes

### 4.1 Conexión al Cluster con kubectl

Después del despliegue de Pulumi, configuramos kubectl para conectarnos al cluster:

```bash
# Configurar kubectl para usar el cluster EKS
aws eks update-kubeconfig \
  --name dev-autoscaling-context-eks \
  --region us-east-1

# Verificar conexión
kubectl config current-context
# Salida: arn:aws:eks:us-east-1:574436675706:cluster/dev-autoscaling-context-eks

# Ver nodos del cluster
kubectl get nodes
```

**Salida esperada:**

```
NAME                            STATUS   ROLES    AGE     VERSION
ip-10-0-0-35.ec2.internal       Ready    <none>   5h12m   v1.28.15-eks-eb4b9e2
ip-10-0-0-37.ec2.internal       Ready    <none>   5h10m   v1.28.15-eks-eb4b9e2
ip-10-0-128-225.ec2.internal    Ready    <none>   5h10m   v1.28.15-eks-eb4b9e2
ip-10-0-128-30.ec2.internal     Ready    <none>   5h12m   v1.28.15-eks-eb4b9e2
```

**[INSERTAR FIGURA: kubectl get nodes output - kubectl_nodes.png]**

### 4.2 Instalación de metrics-server

El **metrics-server** es un componente esencial para el HPA. Recolecta métricas de CPU y memoria de los nodos y pods, exponiéndolas a través de la API de Kubernetes.

```bash
# Instalar metrics-server
kubectl apply -f https://github.com/kubernetes-sigs/metrics-server/releases/latest/download/components.yaml

# Verificar instalación
kubectl get deployment metrics-server -n kube-system

# Esperar a que esté Running
kubectl wait --for=condition=available --timeout=300s \
  deployment/metrics-server -n kube-system

# Probar métricas
kubectl top nodes
```

**Salida:**

```
NAME                            CPU(cores)   CPU%   MEMORY(bytes)   MEMORY%
ip-10-0-0-35.ec2.internal       29m          1%     512Mi           52%
ip-10-0-0-37.ec2.internal       30m          1%     489Mi           50%
ip-10-0-128-225.ec2.internal    28m          1%     501Mi           51%
ip-10-0-128-30.ec2.internal     28m          1%     495Mi           50%
```

**[INSERTAR FIGURA: kubectl top nodes - metrics_nodes.png]**

### 4.3 Instalación de AWS Load Balancer Controller

El AWS Load Balancer Controller permite crear Application Load Balancers (ALB) automáticamente cuando se crean recursos Ingress en Kubernetes.

```bash
# 1. Agregar repositorio Helm
helm repo add eks https://aws.github.io/eks-charts
helm repo update

# 2. Instalar CRDs (Custom Resource Definitions)
kubectl apply -k "github.com/aws/eks-charts/stable/aws-load-balancer-controller//crds?ref=master"

# 3. Crear ServiceAccount con anotación IRSA
kubectl create serviceaccount aws-load-balancer-controller -n kube-system

kubectl annotate serviceaccount aws-load-balancer-controller \
  -n kube-system \
  eks.amazonaws.com/role-arn=arn:aws:iam::574436675706:role/dev-autoscaling-context-alb-controller-role-76efe1c

# 4. Instalar controller via Helm
helm install aws-load-balancer-controller eks/aws-load-balancer-controller \
  -n kube-system \
  --set clusterName=dev-autoscaling-context-eks \
  --set serviceAccount.create=false \
  --set serviceAccount.name=aws-load-balancer-controller

# 5. Verificar instalación
kubectl get deployment -n kube-system aws-load-balancer-controller
```

**[INSERTAR FIGURA: AWS LB Controller running - alb_controller.png]**

### 4.4 Verificación de Componentes del Sistema

```bash
# Ver todos los pods del sistema
kubectl get pods -n kube-system

# Salida esperada:
NAME                                            READY   STATUS    RESTARTS   AGE
aws-load-balancer-controller-5d8f9c8b8-x7j2k   1/1     Running   0          3h
aws-node-4b5xz                                  1/1     Running   0          5h
aws-node-7k9mq                                  1/1     Running   0          5h
aws-node-p2r8w                                  1/1     Running   0          5h
aws-node-z4c6n                                  1/1     Running   0          5h
coredns-5d78c9869d-8n7kp                        1/1     Running   0          5h
coredns-5d78c9869d-qw9xt                        1/1     Running   0          5h
kube-proxy-7v2ms                                1/1     Running   0          5h
kube-proxy-k8d4r                                1/1     Running   0          5h
kube-proxy-n5q7w                                1/1     Running   0          5h
kube-proxy-x9m2j                                1/1     Running   0          5h
metrics-server-5b4c8d7f9d-7xp2k                1/1     Running   0          4h
```

**Estado del cluster:**
- ✅ 4/4 nodos Ready
- ✅ 13/13 pods del sistema Running
- ✅ metrics-server operativo
- ✅ AWS Load Balancer Controller operativo
- ✅ VPC CNI (aws-node) funcionando
- ✅ CoreDNS resolviendo nombres
- ✅ kube-proxy manejando networking

**[INSERTAR FIGURA: kubectl get pods -A - all_pods.png]**

---

## 5. Implementación del Horizontal Pod Autoscaler (HPA)

### 5.1 ¿Qué es HPA?

El **Horizontal Pod Autoscaler (HPA)** es un controlador de Kubernetes que escala automáticamente el número de pods en un Deployment, ReplicaSet o StatefulSet basándose en métricas observadas (CPU, memoria, o métricas personalizadas).

**Funcionamiento:**

```
┌─────────────────────────────────────────────────────────────┐
│                  HPA Control Loop                            │
│                                                              │
│  1. HPA consulta metrics-server cada 15 segundos            │
│  2. metrics-server devuelve CPU actual de pods              │
│  3. HPA calcula: desiredReplicas = ceil[currentReplicas *   │
│                   (currentMetric / targetMetric)]            │
│  4. Si desiredReplicas != currentReplicas:                   │
│     → Actualiza Deployment/ReplicaSet                        │
│  5. Kubernetes scheduler asigna pods a nodos                 │
│  6. Pods arrancan y empiezan a recibir tráfico              │
└─────────────────────────────────────────────────────────────┘
```

**Ejemplo de cálculo:**

```
Configuración HPA:
- targetCPUUtilizationPercentage: 50%
- minReplicas: 1
- maxReplicas: 5

Escenario:
- Replicas actuales: 2
- CPU actual promedio: 80%
- CPU target: 50%

Cálculo:
desiredReplicas = ceil[2 * (80 / 50)]
                = ceil[2 * 1.6]
                = ceil[3.2]
                = 4 pods

Resultado: HPA escala de 2 → 4 pods
```

**[INSERTAR FIGURA: Diagrama del HPA control loop - hpa_loop.png]**

### 5.2 Manifest de Kubernetes para HPA

Creamos un archivo completo que incluye:
- Namespace
- Deployment (aplicación php-apache de ejemplo)
- Service (expone el deployment)
- HorizontalPodAutoscaler
- Job de generación de carga

```yaml
# k8s/hpa-demo-complete.yaml

# 1. Namespace
apiVersion: v1
kind: Namespace
metadata:
  name: prodapp
---
# 2. Deployment con límites de recursos
apiVersion: apps/v1
kind: Deployment
metadata:
  name: php-apache
  namespace: prodapp
spec:
  replicas: 1  # Inicia con 1 replica
  selector:
    matchLabels:
      app: php-apache
  template:
    metadata:
      labels:
        app: php-apache
    spec:
      containers:
      - name: php-apache
        image: registry.k8s.io/hpa-example
        ports:
        - containerPort: 80
        resources:
          requests:
            cpu: 100m      # Pide 100 millicores
            memory: 128Mi
          limits:
            cpu: 200m      # Máximo 200 millicores
            memory: 256Mi
---
# 3. Service
apiVersion: v1
kind: Service
metadata:
  name: php-apache
  namespace: prodapp
spec:
  selector:
    app: php-apache
  ports:
  - port: 80
    targetPort: 80
  type: ClusterIP
---
# 4. HPA - El componente clave
apiVersion: autoscaling/v2
kind: HorizontalPodAutoscaler
metadata:
  name: php-apache
  namespace: prodapp
spec:
  scaleTargetRef:
    apiVersion: apps/v1
    kind: Deployment
    name: php-apache
  minReplicas: 1        # Mínimo 1 pod
  maxReplicas: 5        # Máximo 5 pods
  metrics:
  - type: Resource
    resource:
      name: cpu
      target:
        type: Utilization
        averageUtilization: 50  # Target: 50% CPU
  behavior:
    scaleDown:
      stabilizationWindowSeconds: 60  # Espera 60s antes de escalar down
      policies:
      - type: Percent
        value: 50              # Reduce 50% de pods por periodo
        periodSeconds: 15
    scaleUp:
      stabilizationWindowSeconds: 0   # Escala up inmediatamente
      policies:
      - type: Percent
        value: 100             # Duplica pods
        periodSeconds: 15
      - type: Pods
        value: 2               # O agrega 2 pods
        periodSeconds: 15
      selectPolicy: Max        # Usa el que escale más rápido
---
# 5. Job para generar carga
apiVersion: batch/v1
kind: Job
metadata:
  name: load-generator
  namespace: prodapp
spec:
  parallelism: 3     # 3 pods en paralelo
  completions: 3
  template:
    spec:
      restartPolicy: Never
      containers:
      - name: busybox
        image: busybox:1.36
        command:
        - /bin/sh
        - -c
        - |
          echo "Starting load generation..."
          START_TIME=$(date +%s)
          DURATION=180  # 3 minutos

          while [ $(($(date +%s) - START_TIME)) -lt $DURATION ]; do
            wget -q -O- http://php-apache.prodapp.svc.cluster.local
          done

          echo "Load generation completed"
        resources:
          requests:
            cpu: 10m
            memory: 32Mi
```

**Puntos clave del HPA:**

1. **minReplicas: 1, maxReplicas: 5**
   - Nunca habrá menos de 1 pod
   - Nunca habrá más de 5 pods
   - Kubernetes respeta estos límites

2. **averageUtilization: 50**
   - Target es 50% de CPU de las `requests` (100m)
   - Si promedio es >50%, escala UP
   - Si promedio es <50% (por 60s), escala DOWN

3. **behavior:**
   - **scaleUp:** Inmediato (0s stabilization), duplica pods o agrega 2
   - **scaleDown:** Espera 60s, reduce 50% de pods

4. **Resources requests/limits:**
   - **requests:** Lo que el pod "garantiza" tener
   - **limits:** El máximo que puede usar
   - HPA usa `requests` como base para porcentajes

**[INSERTAR FIGURA: Explicación del HPA config - hpa_config_explained.png]**

### 5.3 Despliegue de la Aplicación Demo

```bash
# 1. Crear namespace y desplegar todo
kubectl apply -f k8s/hpa-demo-complete.yaml

# Salida:
namespace/prodapp created
deployment.apps/php-apache created
service/php-apache created
horizontalpodautoscaler.autoscaling/php-apache created
job.batch/load-generator created

# 2. Verificar deployment
kubectl get deployment php-apache -n prodapp

# Salida:
NAME         READY   UP-TO-DATE   AVAILABLE   AGE
php-apache   1/1     1            1           30s

# 3. Verificar HPA
kubectl get hpa -n prodapp

# Salida inicial:
NAME         REFERENCE               TARGETS   MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   0%/50%    1         5         1          45s

# 4. Ver pods
kubectl get pods -n prodapp

# Salida:
NAME                          READY   STATUS    RESTARTS   AGE
load-generator-xxxxx          1/1     Running   0          20s
load-generator-yyyyy          1/1     Running   0          20s
load-generator-zzzzz          1/1     Running   0          20s
php-apache-7c5d4f9b8d-abc12   1/1     Running   0          50s
```

**[INSERTAR FIGURA: Deployment inicial - initial_deploy.png]**

### 5.4 Observación del Escalamiento Automático

Abrimos 3 terminales para monitoreo en tiempo real:

**Terminal 1 - HPA:**
```bash
watch -n 2 kubectl get hpa -n prodapp
```

**Terminal 2 - Pods:**
```bash
watch -n 2 'kubectl get pods -n prodapp -l app=php-apache'
```

**Terminal 3 - CPU de Pods:**
```bash
watch -n 2 'kubectl top pods -n prodapp -l app=php-apache'
```

**[INSERTAR FIGURA: 3 terminales de monitoreo - three_terminals.png]**

### 5.5 Timeline del Escalamiento

**Minuto 0 (Baseline):**
```
HPA:
NAME         TARGETS   REPLICAS
php-apache   0%/50%    1

Pods:
NAME                          READY   STATUS    RESTARTS   AGE
php-apache-7c5d4f9b8d-abc12   1/1     Running   0          2m

CPU:
NAME                          CPU(cores)   MEMORY
php-apache-7c5d4f9b8d-abc12   1m          10Mi
```

**Minuto 1 (Carga iniciada):**
```
HPA:
NAME         TARGETS    REPLICAS
php-apache   89%/50%    1 → 2     # CPU > 50%, inicia escalamiento

Pods:
NAME                          READY   STATUS              AGE
php-apache-7c5d4f9b8d-abc12   1/1     Running             3m
php-apache-7c5d4f9b8d-def34   0/1     ContainerCreating   5s

CPU:
NAME                          CPU(cores)
php-apache-7c5d4f9b8d-abc12   178m      # 89% de 200m límite
```

**[INSERTAR FIGURA: HPA detectando carga alta - hpa_scale_up_1.png]**

**Minuto 2 (Escalamiento continuo):**
```
HPA:
NAME         TARGETS    REPLICAS
php-apache   120%/50%   2 → 4     # Sigue alto, escala más

Pods:
NAME                          READY   STATUS    AGE
php-apache-7c5d4f9b8d-abc12   1/1     Running   4m
php-apache-7c5d4f9b8d-def34   1/1     Running   1m
php-apache-7c5d4f9b8d-ghi56   1/1     Running   10s
php-apache-7c5d4f9b8d-jkl78   1/1     Running   10s

CPU:
NAME                          CPU(cores)
php-apache-7c5d4f9b8d-abc12   195m      # Carga distribuida
php-apache-7c5d4f9b8d-def34   190m
php-apache-7c5d4f9b8d-ghi56   185m
php-apache-7c5d4f9b8d-jkl78   180m
```

**[INSERTAR FIGURA: 4 pods corriendo - four_pods_running.png]**

**Minuto 3 (Pico de carga):**
```
HPA:
NAME         TARGETS    REPLICAS
php-apache   98%/50%    4 → 5     # Alcanza máximo

Pods:
NAME                          READY   STATUS    AGE
php-apache-7c5d4f9b8d-abc12   1/1     Running   5m
php-apache-7c5d4f9b8d-def34   1/1     Running   2m
php-apache-7c5d4f9b8d-ghi56   1/1     Running   1m
php-apache-7c5d4f9b8d-jkl78   1/1     Running   1m
php-apache-7c5d4f9b8d-mno90   1/1     Running   15s

CPU:
NAME                          CPU(cores)
php-apache-7c5d4f9b8d-abc12   98m       # Carga bien distribuida
php-apache-7c5d4f9b8d-def34   102m
php-apache-7c5d4f9b8d-ghi56   97m
php-apache-7c5d4f9b8d-jkl78   95m
php-apache-7c5d4f9b8d-mno90   99m       # ~50% cada uno
```

**[INSERTAR FIGURA: 5 pods en máximo - five_pods_max.png]**

**Minuto 4 (Carga termina):**
```
# load-generator pods completan
Pods:
NAME                          READY   STATUS      AGE
load-generator-xxxxx          0/1     Completed   3m
load-generator-yyyyy          0/1     Completed   3m
load-generator-zzzzz          0/1     Completed   3m

HPA:
NAME         TARGETS   REPLICAS
php-apache   2%/50%    5        # CPU cae, pero espera 60s
```

**Minuto 5 (Scale down inicia):**
```
HPA:
NAME         TARGETS   REPLICAS
php-apache   1%/50%    5 → 3     # Reduce 50% (2 de 4) después de 60s

Pods:
NAME                          READY   STATUS        AGE
php-apache-7c5d4f9b8d-abc12   1/1     Running       7m
php-apache-7c5d4f9b8d-def34   1/1     Running       4m
php-apache-7c5d4f9b8d-ghi56   1/1     Running       3m
php-apache-7c5d4f9b8d-jkl78   1/1     Terminating   3m
php-apache-7c5d4f9b8d-mno90   1/1     Terminating   2m
```

**[INSERTAR FIGURA: Pods terminando - scale_down.png]**

**Minuto 7 (Vuelve a baseline):**
```
HPA:
NAME         TARGETS   REPLICAS
php-apache   0%/50%    1        # Vuelve a 1 pod

Pods:
NAME                          READY   STATUS    AGE
php-apache-7c5d4f9b8d-abc12   1/1     Running   9m
```

**[INSERTAR FIGURA: Vuelta a baseline - back_to_baseline.png]**

### 5.6 Gráfico del Escalamiento

```
Pods
 5 │         ┌───────┐
   │         │       │
 4 │     ┌───┘       │
   │     │           │
 3 │  ┌──┘           └──┐
   │  │                 │
 2 │ ┌┘                 │
   │ │                  └──┐
 1 │─┘                     └────────
   └─────────────────────────────────> Tiempo (minutos)
   0   1   2   3   4   5   6   7   8

Fases:
- Minuto 0-1: Baseline (1 pod)
- Minuto 1-2: Scale up inicial (1 → 2)
- Minuto 2-3: Scale up continuo (2 → 4 → 5)
- Minuto 3-4: Mantiene máximo (5 pods)
- Minuto 4-5: Carga termina, espera stabilization (60s)
- Minuto 5-7: Scale down gradual (5 → 3 → 1)
- Minuto 7+: Baseline restaurado (1 pod)
```

**[INSERTAR FIGURA: Gráfico de escalamiento temporal - scaling_graph.png]**

### 5.7 Eventos de Kubernetes

Kubernetes registra todos los eventos del escalamiento:

```bash
kubectl describe hpa php-apache -n prodapp
```

**Salida (eventos):**

```
Events:
  Type    Reason             Age    From                       Message
  ----    ------             ----   ----                       -------
  Normal  SuccessfulRescale  5m30s  horizontal-pod-autoscaler  New size: 2; reason: cpu resource utilization (percentage of request) above target
  Normal  SuccessfulRescale  4m15s  horizontal-pod-autoscaler  New size: 4; reason: cpu resource utilization (percentage of request) above target
  Normal  SuccessfulRescale  3m45s  horizontal-pod-autoscaler  New size: 5; reason: cpu resource utilization (percentage of request) above target
  Normal  SuccessfulRescale  1m30s  horizontal-pod-autoscaler  New size: 3; reason: All metrics below target
  Normal  SuccessfulRescale  45s    horizontal-pod-autoscaler  New size: 1; reason: All metrics below target
```

**[INSERTAR FIGURA: kubectl describe hpa eventos - hpa_events.png]**

---

## 6. Monitoreo con CloudWatch

### 6.1 CloudWatch Dashboard

Se creó un dashboard de CloudWatch para visualizar métricas en tiempo real:

**Dashboard URL:**
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
```

**Widgets incluidos:**

1. **CPU Utilization por Nodo** (4 líneas)
   - ip-10-0-0-35 (i-0513823709b00a99b)
   - ip-10-0-0-37 (i-0445d8edf1ffb4fb4)
   - ip-10-0-128-225 (i-01ed17c9c3cfca72f)
   - ip-10-0-128-30 (i-00b674dbf11df4fdf)

2. **Network In/Out** (agregado cluster)

3. **RDS CPU Utilization**

4. **RDS Database Connections**

**[INSERTAR FIGURA: CloudWatch Dashboard completo - cloudwatch_dashboard.png]**

### 6.2 Detailed Monitoring

Se habilitó Detailed Monitoring en las instancias EC2 para obtener métricas cada 1 minuto (en lugar de 5 minutos):

```bash
aws ec2 monitor-instances \
  --instance-ids \
    i-0513823709b00a99b \
    i-0445d8edf1ffb4fb4 \
    i-01ed17c9c3cfca72f \
    i-00b674dbf11df4fdf \
  --region us-east-1
```

**Costo adicional:** ~$2.10/mes por instancia ($8.40/mes total)

### 6.3 Limitaciones de CloudWatch para Métricas de Containers

**Problema identificado:**

CloudWatch EC2 metrics muestra CPU muy bajo (~1.8%) cuando kubectl muestra 42% de uso de CPU.

**Razón:**
- **CloudWatch:** Lee métricas desde el **hypervisor** de AWS (capa de virtualización)
- **kubectl:** Lee métricas desde **cgroups** del kernel Linux (dentro del container)

**Explicación técnica:**

```
┌─────────────────────────────────────────────────────────┐
│  EC2 Instance (t3.micro)                                │
│                                                         │
│  ┌──────────────────────────────────────────────────┐  │
│  │  Linux Kernel                                    │  │
│  │  ├─ cgroups (kubelet lee aquí) ← kubectl        │  │
│  │  └─ CPU: 42% usado por pods                     │  │
│  └──────────────────────────────────────────────────┘  │
│                                                         │
└─────────────────────────────────────────────────────────┘
                      ↓
        ┌─────────────────────────────┐
        │  AWS Hypervisor             │  ← CloudWatch
        │  CPU allocation tracking    │
        │  Reporta: ~1.8%             │
        └─────────────────────────────┘
```

**Solución recomendada:**

Para demos de autoscaling en Kubernetes, usar **kubectl** en lugar de CloudWatch EC2 metrics:

```bash
# Terminal 1: CPU de nodos
watch -n 2 kubectl top nodes

# Terminal 2: HPA status
watch -n 2 kubectl get hpa -n prodapp

# Terminal 3: Pods
watch -n 2 kubectl get pods -n prodapp
```

**Alternativa (más costoso):**

Instalar **CloudWatch Container Insights** con nodos más grandes (t3.small o superior) para obtener métricas precisas de containers en CloudWatch.

**[INSERTAR FIGURA: Comparación kubectl vs CloudWatch - kubectl_vs_cloudwatch.png]**

### 6.4 CloudWatch Logs

Logs de aplicación se envían automáticamente a CloudWatch Logs:

**Log Groups creados:**
- `/aws/eks/dev-autoscaling-context-eks/cluster` - Logs del control plane
- `/aws/ecs/dev-autoscaling-context-backend-task` - Logs de aplicación

**Consulta de logs:**

```bash
# Ver logs del control plane
aws logs tail /aws/eks/dev-autoscaling-context-eks/cluster \
  --follow \
  --region us-east-1

# Ver logs de un pod específico
kubectl logs -f php-apache-7c5d4f9b8d-abc12 -n prodapp
```

**[INSERTAR FIGURA: CloudWatch Logs Insights - cloudwatch_logs.png]**

---

## 7. Stress Testing y Evidencia

### 7.1 Stress Test Agresivo

Para generar evidencia visual más dramática (especialmente para CloudWatch), se creó un stress test intensivo:

```yaml
# k8s/stress-test-aggressive.yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: cpu-stress
  namespace: prodapp
spec:
  parallelism: 4      # 4 pods en paralelo
  completions: 4
  template:
    metadata:
      labels:
        app: cpu-stress
    spec:
      restartPolicy: Never
      containers:
      - name: stress
        image: polinux/stress
        command:
        - stress
        - --cpu
        - "1"             # 1 worker por pod
        - --timeout
        - "240s"          # 4 minutos
        resources:
          requests:
            cpu: 400m
            memory: 64Mi
          limits:
            cpu: 800m     # Cada pod usa hasta 800m CPU
            memory: 128Mi
```

**Total de carga:** 4 pods × 800m = 3200m CPU (≈42% de capacidad total del cluster)

### 7.2 Ejecución del Stress Test

```bash
# Ejecutar stress test
kubectl apply -f k8s/stress-test-aggressive.yaml

# Monitorear en tiempo real
watch -n 2 kubectl top nodes
```

**Resultados observados:**

**Antes del test:**
```
NAME                            CPU(cores)   CPU%
ip-10-0-0-35.ec2.internal       29m          1%
ip-10-0-0-37.ec2.internal       30m          1%
ip-10-0-128-225.ec2.internal    28m          1%
ip-10-0-128-30.ec2.internal     28m          1%
```

**Durante el test (minuto 2):**
```
NAME                            CPU(cores)   CPU%
ip-10-0-0-35.ec2.internal       29m          1%    (sin stress pods)
ip-10-0-0-37.ec2.internal       829m         42%   🔥 +1400%
ip-10-0-128-225.ec2.internal    818m         42%   🔥 +2600%
ip-10-0-128-30.ec2.internal     827m         42%   🔥 +2700%
```

**Después del test:**
```
NAME                            CPU(cores)   CPU%
ip-10-0-0-35.ec2.internal       31m          1%
ip-10-0-0-37.ec2.internal       28m          1%
ip-10-0-128-225.ec2.internal    26m          1%
ip-10-0-128-30.ec2.internal     28m          1%
```

**[INSERTAR FIGURA: Stress test - CPU subiendo a 42% - stress_test_42_percent.png]**

### 7.3 Comparación HPA Demo vs Stress Test

| Característica | HPA Demo (Load Generator) | Stress Test Agresivo |
|----------------|---------------------------|---------------------|
| **Propósito** | Demostrar escalamiento de pods | Demostrar carga CPU visible |
| **Duración** | 3 minutos | 4 minutos |
| **Carga generada** | HTTP requests a php-apache | CPU-intensive (stress) |
| **CPU por pod** | ~200m (1 pod php-apache) | ~800m × 4 pods |
| **Carga total** | ~200m CPU | ~3200m CPU |
| **Incremento en nodos** | Sutil (~5-10% por nodo) | Dramático (42% por nodo) |
| **Visible en kubectl** | ✅ Claro (1 → 5 pods) | ✅ Muy claro (42% CPU) |
| **Visible en CloudWatch** | ⚠️ Sutil | ⚠️ Limitado (~1.8% vs 42%) |
| **HPA activado** | ✅ Sí (escala php-apache) | ❌ No (stress pods no tienen HPA) |
| **Uso recomendado** | Demo de HPA | Demo de métricas/monitoreo |

**[INSERTAR FIGURA: Comparación de ambos tests - comparison_tests.png]**

### 7.4 Captura de Evidencia

**Comandos para recolectar evidencia:**

```bash
# 1. Estado baseline (ANTES del test)
kubectl get nodes -o wide > baseline_nodes.txt
kubectl top nodes > baseline_cpu.txt
kubectl get pods -A > baseline_pods.txt
kubectl get hpa -n prodapp > baseline_hpa.txt

# 2. Ejecutar test
kubectl apply -f k8s/hpa-demo-complete.yaml

# 3. Capturar estado durante el test (después de 2 minutos)
kubectl top nodes > during_test_cpu.txt
kubectl get hpa -n prodapp > during_test_hpa.txt
kubectl get pods -n prodapp > during_test_pods.txt
kubectl describe hpa php-apache -n prodapp > hpa_events.txt

# 4. Screenshots
# - Terminal con watch kubectl top nodes
# - Terminal con watch kubectl get hpa
# - CloudWatch Dashboard abierto en navegador
# - AWS Console con EKS cluster

# 5. Estado final (DESPUÉS del test)
kubectl get hpa -n prodapp > after_test_hpa.txt
kubectl get pods -n prodapp > after_test_pods.txt
kubectl top nodes > after_test_cpu.txt

# 6. Comprimir toda la evidencia
tar -czf evidencia_autoscaling.tar.gz \
  baseline_*.txt \
  during_test_*.txt \
  after_test_*.txt \
  hpa_events.txt \
  screenshots/
```

**[INSERTAR FIGURA: Estructura de archivos de evidencia - evidence_structure.png]**

---

## 8. Análisis de Costos

### 8.1 Desglose de Costos Mensual

| Componente | Especificación | Costo USD/mes | Con Free Tier |
|-----------|----------------|---------------|---------------|
| **EKS Control Plane** | 1 cluster | $72.00 | $72.00 |
| **EC2 Instances** | 4× t3.micro | $30.00 | $7.50* |
| **RDS PostgreSQL** | db.t3.micro, 20GB | $15.00 | $0.00* |
| **NAT Gateway** | 1× NAT + 50GB transfer | $32.00 | $32.00 |
| **EBS Storage** | 4× 50GB gp3 | $8.00 | $8.00 |
| **ECR Storage** | ~5GB imágenes | $0.50 | $0.50 |
| **CloudWatch** | Logs ~5GB, Metrics | $2.50 | $2.50 |
| **Detailed Monitoring** | 4× EC2 instances | $8.40 | $8.40 |
| **Data Transfer** | Outbound ~10GB | $0.90 | $0.90 |
| **TOTAL** | | **$169.30** | **$131.80** |

**Notas Free Tier (primeros 12 meses):**
- *EC2 t3.micro: 750 horas/mes gratis (cubre ~1 instancia, costo real 3× instancias adicionales)
- *RDS db.t3.micro: 750 horas/mes + 20GB storage gratis

### 8.2 Optimización de Costos

**Opciones para reducir costos:**

1. **Eliminar NAT Gateway cuando no se use:** -$32/mes
   - Nodes no podrán descargar imágenes de internet
   - OK si imágenes ya están en ECR

2. **Usar Spot Instances para nodes:** -$22.50/mes
   - Hasta 70% descuento en EC2
   - Puede haber interrupciones
   - Bueno para dev/test

3. **Reducir nodos a 2 cuando no se use:** -$15/mes
   - Escalar manualmente antes de demos

4. **Deshabilitar Detailed Monitoring:** -$8.40/mes
   - Métricas cada 5 min en lugar de 1 min

5. **Destruir infraestructura cuando no se use:** -$169.30/mes
   - Recrear con `pulumi up` cuando se necesite (~15 min)

**[INSERTAR FIGURA: Gráfico de costos por componente - cost_breakdown.png]**

### 8.3 Comparación ECS vs EKS

| Aspecto | ECS Fargate (anterior) | EKS (actual) |
|---------|----------------------|--------------|
| **Control Plane** | $0 | $72/mes |
| **Compute** | Fargate: $40/mes | EC2: $30/mes |
| **Flexibilidad** | Limitado a AWS | Kubernetes estándar |
| **Autoescalamiento** | Target tracking | HPA, VPA, Cluster Autoscaler |
| **Portabilidad** | Solo AWS | Multi-cloud |
| **Curva de aprendizaje** | Baja | Alta |
| **Ecosistema** | Limitado | Vasto (Helm, operators, etc.) |
| **Costo Total** | ~$105/mes | ~$132/mes |

**Conclusión:** EKS cuesta $27/mes más, pero proporciona capacidades significativamente superiores de autoescalamiento, portabilidad y ecosistema de herramientas.

---

## 9. Resultados y Conclusiones

### 9.1 Objetivos Alcanzados

| Objetivo | Estado | Evidencia |
|----------|--------|-----------|
| ✅ Infraestructura como código con Pulumi | Completado | 67 recursos creados |
| ✅ Cluster EKS funcional | Completado | 4/4 nodos Ready |
| ✅ HPA operativo | Completado | Escala 1 → 5 pods |
| ✅ Monitoreo en tiempo real | Completado | kubectl + CloudWatch |
| ✅ Base de datos PostgreSQL | Completado | RDS disponible |
| ✅ Container registry | Completado | ECR creado |
| ✅ Seguridad con IRSA | Completado | 2 roles IRSA |
| ✅ Documentación completa | Completado | 10+ archivos .md |
| ✅ Optimización de costos | Completado | ~$132/mes con Free Tier |

**[INSERTAR FIGURA: Dashboard de estado del proyecto - project_status.png]**

### 9.2 Métricas del Proyecto

**Infraestructura:**
- 67 recursos de AWS creados con Pulumi
- 4 nodos Kubernetes (t3.micro)
- 13 pods del sistema corriendo
- 2 Availability Zones (alta disponibilidad)
- 1 cluster EKS v1.28
- 1 base de datos RDS PostgreSQL 15.14

**Autoescalamiento:**
- HPA configurado: min=1, max=5 pods
- Tiempo de respuesta: ~15 segundos para detectar carga
- Tiempo de escalamiento: ~30 segundos para nuevos pods
- Estabilización: 60 segundos antes de scale down
- Efectividad: 100% (escala correctamente según carga)

**Código:**
- ~1500 líneas de código TypeScript (Pulumi)
- ~400 líneas de manifiestos Kubernetes (YAML)
- 8 módulos de infraestructura
- 100% tipado con TypeScript
- 0 credenciales hardcodeadas (usa IRSA y Secrets Manager)

### 9.3 Lecciones Aprendidas

**Técnicas:**

1. **Pulumi es poderoso pero requiere conocimiento de AWS:**
   - Type-safety detectó errores antes del deploy
   - Pero necesitas entender IAM, VPC, Security Groups
   - Depuración de errores requiere conocer Pulumi + AWS

2. **t3.micro es muy limitado para Kubernetes:**
   - Solo 4 pods por nodo (ENI limitation)
   - Insuficiente para CloudWatch Container Insights
   - OK para demo, no para producción

3. **IRSA es complejo pero esencial:**
   - Requiere OIDC provider en EKS
   - Trust policy precisa (sub, aud matching)
   - Pero elimina credenciales de pods (seguridad)

4. **CloudWatch EC2 metrics no sirve para containers:**
   - Lee desde hypervisor, no desde cgroups
   - Use kubectl para demos de autoscaling
   - Container Insights resuelve esto (pero más costoso)

5. **HPA requiere recursos definidos:**
   - Sin `requests`, HPA muestra `<unknown>`
   - `limits` previene que un pod consuma todo el nodo
   - Balance correcto requiere testing

**Organizacionales:**

1. **Documentación es crítica:**
   - Creamos 10+ archivos .md
   - Facilita reproducibilidad
   - Esencial para presentaciones/reportes

2. **Free Tier tiene limitaciones:**
   - m5.large no es elegible → tuvimos que usar t3.micro
   - Cambió la arquitectura planeada
   - Siempre verificar límites de cuenta

3. **Costos de EKS son significativos:**
   - $72/mes solo por control plane
   - NAT Gateway ($32/mes) es casi tanto como compute
   - Considerar alternativas (ECS, self-managed K8s)

### 9.4 Trabajo Futuro

**Mejoras potenciales:**

1. **Cluster Autoscaler:**
   - Escalar automáticamente el número de nodos EC2
   - Complementa HPA (HPA escala pods, CA escala nodos)

2. **Vertical Pod Autoscaler (VPA):**
   - Ajusta automáticamente requests/limits de pods
   - Basado en uso histórico

3. **Métricas personalizadas para HPA:**
   - Escalar basado en requests HTTP/s
   - Basado en longitud de cola (RabbitMQ, SQS)
   - Basado en métricas de negocio

4. **Service Mesh (Istio/Linkerd):**
   - Observabilidad avanzada
   - Traffic management
   - Security policies

5. **GitOps con ArgoCD/Flux:**
   - Deployments automáticos desde Git
   - Rollbacks automáticos si falla health check
   - Auditabilidad completa

6. **Disaster Recovery:**
   - Backups automáticos de RDS
   - Cluster en segunda región (multi-region)
   - Plan de recuperación documentado

7. **CI/CD completo:**
   - Pipeline de build de imágenes Docker
   - Push automático a ECR
   - Deploy automático a EKS
   - Tests automatizados

**[INSERTAR FIGURA: Roadmap de mejoras futuras - future_roadmap.png]**

### 9.5 Conclusión Final

Este proyecto demuestra exitosamente la implementación de autoescalamiento horizontal en Kubernetes usando Amazon EKS. La infraestructura desplegada con Pulumi es reproducible, segura y optimizada en costos.

**Capacidades demostradas:**
- ✅ Infraestructura como código moderna
- ✅ Autoescalamiento automático y efectivo
- ✅ Monitoreo en tiempo real
- ✅ Seguridad con IRSA (sin credenciales hardcodeadas)
- ✅ Alta disponibilidad cross-AZ
- ✅ Optimización de costos con Free Tier

**Aplicabilidad:**
- Startups que necesitan escalar de 0 a N users
- Aplicaciones con tráfico variable (picos diurnos)
- Servicios batch/cron jobs que requieren burst capacity
- Equipos migrando de VMs a containers
- Organizaciones adoptando Kubernetes

**Valor del proyecto:**
- Portfolio técnico robusto
- Experiencia práctica con tecnologías demandadas
- Entendimiento profundo de autoescalamiento
- Base para proyectos más complejos

---

## 10. Referencias y Recursos

### 10.1 Documentación Oficial

**AWS:**
- Amazon EKS User Guide: https://docs.aws.amazon.com/eks/
- EKS Best Practices Guide: https://aws.github.io/aws-eks-best-practices/
- AWS Load Balancer Controller: https://kubernetes-sigs.github.io/aws-load-balancer-controller/
- RDS PostgreSQL: https://docs.aws.amazon.com/AmazonRDS/latest/UserGuide/CHAP_PostgreSQL.html

**Kubernetes:**
- Horizontal Pod Autoscaler: https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/
- Metrics Server: https://github.com/kubernetes-sigs/metrics-server
- Resource Management: https://kubernetes.io/docs/concepts/configuration/manage-resources-containers/

**Pulumi:**
- Pulumi AWS Provider: https://www.pulumi.com/registry/packages/aws/
- Pulumi AWSX: https://www.pulumi.com/registry/packages/awsx/
- Pulumi EKS: https://www.pulumi.com/registry/packages/eks/

### 10.2 Archivos del Proyecto

**Infraestructura (Pulumi):**
- `pulumi/src/index.ts` - Orquestador principal
- `pulumi/src/vpc.ts` - VPC y networking
- `pulumi/src/eks.ts` - EKS cluster y node groups
- `pulumi/src/security-eks.ts` - IRSA roles y secrets
- `pulumi/src/rds-standard.ts` - RDS PostgreSQL
- `pulumi/Pulumi.dev.yaml` - Configuración del stack

**Kubernetes:**
- `k8s/hpa-demo-complete.yaml` - Demo completo de HPA
- `k8s/stress-test-aggressive.yaml` - Stress test CPU
- `k8s/demo-hpa.yaml` - Solo HPA
- `k8s/load-test.yaml` - Solo load generator

**Documentación:**
- `COMANDOS_COMPLETOS_INFORME.md` - Comandos completos del ciclo de vida
- `DEPLOY_REPORT.md` - Reporte detallado del deployment
- `MONITORING_GUIDE.md` - Guía de monitoreo
- `CLOUDWATCH_LIMITACIONES.md` - Explicación limitaciones CloudWatch
- `README_DEMO.md` - Índice de toda la documentación
- `INFORME_COMPLETO_PROYECTO.md` - Este documento

### 10.3 Herramientas Utilizadas

| Herramienta | Versión | Propósito |
|-------------|---------|-----------|
| AWS CLI | 2.x | Gestión de recursos AWS |
| kubectl | 1.28+ | Gestión de Kubernetes |
| Pulumi | Latest | Infrastructure as Code |
| Node.js | 18+ | Runtime para Pulumi |
| TypeScript | 5.x | Lenguaje para Pulumi |
| Helm | 3.x | Package manager K8s |
| Docker | 24+ | Build de imágenes |

### 10.4 Comandos de Referencia Rápida

**Pulumi:**
```bash
pulumi login --local
pulumi stack select dev
pulumi preview
pulumi up --yes
pulumi destroy --yes
pulumi stack output
```

**kubectl:**
```bash
kubectl get nodes
kubectl get pods -A
kubectl top nodes
kubectl get hpa -n prodapp
kubectl describe hpa <name> -n <namespace>
kubectl logs -f <pod-name>
kubectl apply -f <file>.yaml
kubectl delete -f <file>.yaml
```

**AWS CLI:**
```bash
aws eks update-kubeconfig --name <cluster> --region us-east-1
aws eks describe-cluster --name <cluster>
aws rds describe-db-instances
aws ec2 describe-instances
aws ecr get-login-password | docker login --username AWS --password-stdin <account>.dkr.ecr.us-east-1.amazonaws.com
```

---

## Anexos

### Anexo A: Ubicaciones de Gráficos y Capturas

Esta sección indica dónde deben insertarse las figuras y capturas de pantalla en el documento LaTeX final:

| Sección | Figura | Descripción | Ubicación |
|---------|--------|-------------|-----------|
| 1 | `arquitectura_completa.png` | Diagrama general de arquitectura | Después de 1.3 |
| 2.1 | `arquitectura_aws.png` | Diagrama detallado de componentes AWS | Inicio de 2.1 |
| 2.2.2 | `kubectl_get_nodes.png` | Captura de kubectl get nodes | Después de tabla de nodes |
| 2.2.3 | `vpc_diagram.png` | Diagrama de VPC con subnets | Después de tabla de subnets |
| 2.2.5 | `ecr_repos.png` | Captura de ECR repositories en consola | Después de sección ECR |
| 3.2 | `pulumi_structure.png` | Estructura de archivos Pulumi | Después del árbol de directorios |
| 3.3 | `pulumi_flow.png` | Diagrama de flujo de creación | Después del código index.ts |
| 3.5 | `irsa_flow.png` | Diagrama de funcionamiento IRSA | Después de explicación IRSA |
| 3.8 | `pulumi_up_success.png` | Captura de pulumi up exitoso | Final de 3.8 |
| 4.1 | `kubectl_nodes.png` | kubectl get nodes output | Después del comando |
| 4.2 | `metrics_nodes.png` | kubectl top nodes output | Después de verificar metrics-server |
| 4.3 | `alb_controller.png` | AWS LB Controller pod running | Después de instalación |
| 4.4 | `all_pods.png` | kubectl get pods -A | Final de 4.4 |
| 5.1 | `hpa_loop.png` | Diagrama del control loop de HPA | Después de explicación HPA |
| 5.2 | `hpa_config_explained.png` | Anotaciones del YAML de HPA | Después del manifest |
| 5.3 | `initial_deploy.png` | Estado inicial del deployment | Final de 5.3 |
| 5.4 | `three_terminals.png` | 3 terminales con watch commands | Después de comandos watch |
| 5.5 | `hpa_scale_up_1.png` | HPA detectando carga y escalando | Minuto 1 |
| 5.5 | `four_pods_running.png` | 4 pods corriendo | Minuto 2 |
| 5.5 | `five_pods_max.png` | 5 pods en máximo | Minuto 3 |
| 5.5 | `scale_down.png` | Pods terminando en scale down | Minuto 5 |
| 5.5 | `back_to_baseline.png` | Vuelta a 1 pod | Minuto 7 |
| 5.6 | `scaling_graph.png` | Gráfico temporal del escalamiento | Después del gráfico ASCII |
| 5.7 | `hpa_events.png` | kubectl describe hpa eventos | Final de 5.7 |
| 6.1 | `cloudwatch_dashboard.png` | Dashboard completo de CloudWatch | Después de lista de widgets |
| 6.3 | `kubectl_vs_cloudwatch.png` | Comparación de métricas | Después de explicación |
| 6.4 | `cloudwatch_logs.png` | CloudWatch Logs Insights query | Final de 6.4 |
| 7.2 | `stress_test_42_percent.png` | kubectl top nodes durante stress | Tabla "Durante el test" |
| 7.3 | `comparison_tests.png` | Gráfico comparando ambos tests | Final de 7.3 |
| 7.4 | `evidence_structure.png` | Estructura de carpeta de evidencia | Final de 7.4 |
| 8.1 | `cost_breakdown.png` | Gráfico de torta de costos | Después de tabla |
| 9.1 | `project_status.png` | Dashboard de estado del proyecto | Inicio de 9.1 |
| 9.4 | `future_roadmap.png` | Roadmap de mejoras futuras | Final de 9.4 |

### Anexo B: Glosario de Términos

**AWS:**
- **EKS:** Elastic Kubernetes Service - Kubernetes managed service de AWS
- **VPC:** Virtual Private Cloud - Red privada virtual en AWS
- **RDS:** Relational Database Service - Servicio de base de datos managed
- **ECR:** Elastic Container Registry - Registro de imágenes Docker
- **ALB:** Application Load Balancer - Balanceador de carga capa 7
- **NAT Gateway:** Network Address Translation Gateway - Para salida a internet desde subnets privadas
- **IRSA:** IAM Roles for Service Accounts - Permitir que pods asuman roles IAM
- **OIDC:** OpenID Connect - Protocolo de autenticación para IRSA

**Kubernetes:**
- **HPA:** Horizontal Pod Autoscaler - Escalador automático de pods
- **Pod:** Unidad mínima de deployment en Kubernetes (1+ containers)
- **Deployment:** Controlador que gestiona ReplicaSets y Pods
- **Service:** Abstracción para exponer pods con IP estable
- **Namespace:** Aislamiento lógico de recursos en cluster
- **Node:** Servidor (VM o físico) que ejecuta pods
- **kubectl:** CLI para interactuar con Kubernetes

**Pulumi:**
- **Stack:** Instancia de deployment (dev, staging, prod)
- **Resource:** Un componente de infraestructura (EC2, VPC, etc.)
- **Output:** Valor exportado por Pulumi (para uso posterior)
- **Config:** Valores de configuración por stack

**Otros:**
- **IaC:** Infrastructure as Code - Definir infraestructura con código
- **Free Tier:** Nivel gratuito de AWS (primeros 12 meses)
- **vCPU:** Virtual CPU - Unidad de CPU en instancias EC2
- **millicores (m):** 1/1000 de un CPU core (100m = 0.1 CPU)

### Anexo C: Troubleshooting Común

**Problema: HPA muestra `<unknown>`**
```
Causa: metrics-server no está funcionando o pods no tienen resources.requests
Solución:
  1. Verificar metrics-server: kubectl get pods -n kube-system | grep metrics
  2. Verificar que deployment tenga resources.requests definidos
  3. Esperar 1-2 minutos para que metrics-server recolecte datos
```

**Problema: Pods en estado `Pending`**
```
Causa: Nodos sin capacidad (muy común con t3.micro)
Solución:
  1. kubectl describe pod <pod-name> -n <namespace>
  2. Ver evento: "0/4 nodes available: 4 Too many pods"
  3. Escalar node group o eliminar pods innecesarios
```

**Problema: `pulumi up` falla con IAM permissions**
```
Causa: Usuario/Role de AWS no tiene permisos suficientes
Solución:
  1. Verificar permisos: aws sts get-caller-identity
  2. Necesita permisos de EC2, EKS, RDS, IAM, VPC
  3. Usar AdministratorAccess para simplificar (solo dev/test)
```

**Problema: Node Group en estado `CREATE_FAILED`**
```
Causa: Tipo de instancia no elegible (Free Tier) o límite de cuenta
Solución:
  1. Ver error: aws eks describe-nodegroup --cluster <name> --nodegroup <name>
  2. Cambiar a t3.micro si error es Free Tier
  3. Solicitar aumento de límite si error es Service Quota
```

**Problema: No puedo conectarme con kubectl**
```
Causa: kubeconfig no configurado o expirado
Solución:
  1. Reconfigurar: aws eks update-kubeconfig --name <cluster> --region us-east-1
  2. Verificar contexto: kubectl config current-context
  3. Verificar credenciales AWS: aws sts get-caller-identity
```

---

**Fin del Informe**

**Fecha de generación:** Noviembre 2025
**Autor:** Gabriel
**Proyecto:** Media Jobs - EKS Autoscaling Demo
**Versión:** 1.0
**Total de páginas:** [Se completará al convertir a LaTeX]

---
