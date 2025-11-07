# Autoscaling Context - AWS Infrastructure Deployment

**Stack**: `dev`
**Region**: `us-east-1`
**Project**: `autoscaling-context`
**Deployment Date**: 2025-01-01

---

## Scripts de Testing de Autoescalado

Para probar el autoescalado horizontal (HPA) con carga agresiva:

```bash
# Test completo automatizado (recomendado)
bash scripts/test-autoscaling-aggressive.sh

# O control manual
bash scripts/start-load-aggressive.sh   # Iniciar carga
bash scripts/monitor-hpa.sh             # Monitorear en tiempo real
bash scripts/stop-load-aggressive.sh    # Detener carga
```

Ver [scripts/README.md](scripts/README.md) para detalles completos.

---

## Estado Actual del Deployment

⚠️ **Blocker Detectado**: Pulumi CLI no está instalado en el entorno de ejecución.

**Ambiente Validado**:
- ✅ Node.js v20.18.0
- ✅ AWS CLI 1.42.59
- ✅ Docker 28.4.0
- ❌ Pulumi CLI (requerido para despliegue)

**Acción Requerida**:

En Windows PowerShell (como administrador):
```powershell
# Opción 1: Chocolatey
choco install pulumi

# Opción 2: Instalador directo
# Descargar de: https://www.pulumi.com/docs/install/
```

En Linux/macOS:
```bash
curl -fsSL https://get.pulumi.com | sh
```

Una vez instalado Pulumi, ejecutar los comandos de la sección siguiente.

---

## Arquitectura Desplegada

```
┌──────────────────────────────────────────────────────────────┐
│                    CloudFront CDN                             │
│              (Frontend estático desde S3)                     │
└────────────────────────┬─────────────────────────────────────┘
                         │ HTTPS
                         │
┌────────────────────────▼─────────────────────────────────────┐
│         Application Load Balancer (ALB)                       │
│         • Listener 80 → 301 redirect HTTPS                   │
│         • Listener 443: /api/* → Backend Target Group        │
└─────────────────┬────────────────────────────────────────────┘
                  │
        ┌─────────▼──────────┐
        │  ECS Fargate       │        ┌──────────────────────┐
        │  ┌──────────────┐  │        │  Aurora Serverless   │
        │  │ Backend Task │──┼───────▶│  PostgreSQL v2       │
        │  │  FastAPI     │  │        │  (0.5-4 ACUs)        │
        │  │  (Auto 1-4)  │  │        └──────────────────────┘
        │  └──────────────┘  │
        └────────────────────┘
                  │
        ┌─────────▼──────────┐
        │  CloudWatch        │
        │  • Logs            │
        │  • Dashboard       │
        │  • Alarms → SNS    │
        └────────────────────┘
```

### Recursos AWS Creados

1. **VPC**: 10.0.0.0/16 en 2 AZs (us-east-1a, us-east-1b)
   - 2 subnets públicas (ALB, NAT Gateway)
   - 2 subnets privadas (ECS tasks, Aurora)
   - 1 NAT Gateway (dev cost-optimized)
   - Internet Gateway

2. **ECS Fargate Cluster**:
   - Service: `dev-backend-svc`
   - Tasks: 512 CPU / 1024 MB RAM
   - **Autoscaling**: 1-4 tasks
   - Políticas: CPU 60% + RequestCountPerTarget 700/min

3. **Aurora PostgreSQL Serverless v2**:
   - Cluster: `dev-autoscaling-context-aurora`
   - Engine: PostgreSQL 15.4
   - **Autoscaling**: 0.5-4 ACUs
   - Backups: 7 días retention
   - Subnets privadas, security group restrictivo

4. **Application Load Balancer**:
   - Público (subnets públicas)
   - Target Group: backend ECS tasks port 8000
   - Health check: `/health` (30s interval)
   - Path routing: `/api/*` → backend

5. **S3 + CloudFront**:
   - Bucket privado: `dev-autoscaling-context-frontend`
   - CloudFront OAC (Origin Access Control)
   - Cache policies optimizadas

6. **Observabilidad**:
   - Dashboard: `dev-autoscaling-context-dashboard`
   - 5 alarmas SNS (5xx, response time, CPU, failures, DB connections)
   - Log Groups: `/aws/ecs/dev-backend-task` (14 días retention)

7. **Seguridad**:
   - Secrets Manager: DB credentials
   - SSM Parameter Store: JWT secret
   - IAM roles mínimo privilegio
   - Security Groups restrictivos

8. **ECR Repositories**:
   - `dev-autoscaling-context-backend`
   - `dev-autoscaling-context-frontend`

---

## Comandos de Despliegue (Ejecución Completa)

### 1. Validar Cuenta AWS

```bash
aws sts get-caller-identity
```

**Output esperado**:
```json
{
    "UserId": "AIDACKCEVSQ6C2EXAMPLE",
    "Account": "123456789012",
    "Arn": "arn:aws:iam::123456789012:user/DevUser"
}
```

### 2. Instalar Dependencias Pulumi

```bash
cd pulumi
npm ci
```

### 3. Login a Pulumi

```bash
# Opción 1: Pulumi Cloud (gratis)
pulumi login

# Opción 2: Estado local (sin cuenta)
pulumi login --local
```

### 4. Crear y Configurar Stack `dev`

```bash
# Crear stack (si no existe)
pulumi stack init dev

# O seleccionar si ya existe
pulumi stack select dev
```

### 5. Configurar Parámetros (Variables Fijas)

```bash
# AWS y proyecto
pulumi config set aws:region us-east-1
pulumi config set projectName autoscaling-context
pulumi config set environment dev
pulumi config set cidr 10.0.0.0/16

# Networking
pulumi config set natGateways 1

# ALB
pulumi config set albIdleTimeout 60

# ECS Autoscaling
pulumi config set minTasks 1
pulumi config set maxTasks 4
pulumi config set cpuTarget 60
pulumi config set reqPerTarget 700

# Aurora Autoscaling
pulumi config set auroraMinACU 0.5
pulumi config set auroraMaxACU 4

# Database
pulumi config set dbName appdb
pulumi config set dbUsername appuser

# Logs
pulumi config set logRetentionDays 14

# DNS (vacío por ahora, sin Route53)
pulumi config set domainName "" --plaintext
pulumi config set hostedZoneId "" --plaintext
```

### 6. Configurar Secretos

```bash
# JWT Secret (usado por backend para autenticación)
pulumi config set --secret jwtSecret "$(openssl rand -hex 32)"

# Database Password
pulumi config set --secret dbPassword "$(openssl rand -base64 24)"
```

### 7. Login a ECR y Build/Push Imágenes Docker

```bash
# Obtener Account ID
ACCOUNT_ID=$(aws sts get-caller-identity --query Account --output text)
echo "AWS Account ID: $ACCOUNT_ID"

# Login a ECR
aws ecr get-login-password --region us-east-1 | \
  docker login --username AWS --password-stdin \
  ${ACCOUNT_ID}.dkr.ecr.us-east-1.amazonaws.com

# Build y push backend
cd ../app/backend
BACKEND_REPO="${ACCOUNT_ID}.dkr.ecr.us-east-1.amazonaws.com/dev-autoscaling-context-backend"
docker build -t autoscaling-context-backend:latest .
docker tag autoscaling-context-backend:latest ${BACKEND_REPO}:latest
docker tag autoscaling-context-backend:latest ${BACKEND_REPO}:$(date +%Y%m%d-%H%M%S)
docker push ${BACKEND_REPO}:latest
docker push ${BACKEND_REPO}:$(date +%Y%m%d-%H%M%S)

# Build y push frontend
cd ../frontend
FRONTEND_REPO="${ACCOUNT_ID}.dkr.ecr.us-east-1.amazonaws.com/dev-autoscaling-context-frontend"
docker build --build-arg VITE_API_BASE=/api -t autoscaling-context-frontend:latest .
docker tag autoscaling-context-frontend:latest ${FRONTEND_REPO}:latest
docker tag autoscaling-context-frontend:latest ${FRONTEND_REPO}:$(date +%Y%m%d-%H%M%S)
docker push ${FRONTEND_REPO}:latest
docker push ${FRONTEND_REPO}:$(date +%Y%m%d-%H%M%S)

cd ../../pulumi
```

**Nota**: Si los repositorios ECR no existen aún, ejecutar primero `pulumi up` con imágenes placeholder, luego hacer push y force-redeploy.

### 8. Preview y Deploy

```bash
# Vista previa de recursos a crear (~40 recursos)
pulumi preview

# Deploy (tarda 15-20 minutos)
pulumi up --yes
```

**Output esperado** (parcial):
```
Updating (dev)

     Type                                 Name                                  Status
 +   pulumi:pulumi:Stack                  media-jobs-dev                        created
 +   ├─ awsx:ec2:Vpc                      dev-autoscaling-context-vpc           created
 +   ├─ aws:iam:Role                      dev-ecs-task-execution-role           created
 +   ├─ aws:ecs:Cluster                   dev-autoscaling-context-cluster       created
 +   ├─ aws:rds:Cluster                   dev-autoscaling-context-aurora        created (15m)
 +   ├─ aws:lb:LoadBalancer               dev-autoscaling-context-alb           created (5m)
 +   ├─ aws:cloudfront:Distribution       dev-autoscaling-context-cf-dist       created (10m)
 +   └─ aws:cloudwatch:Dashboard          dev-autoscaling-context-dashboard     created

Outputs:
    albDnsName           : "dev-autoscaling-context-alb-1234567890.us-east-1.elb.amazonaws.com"
    albUrl               : "http://dev-autoscaling-context-alb-1234567890.us-east-1.elb.amazonaws.com"
    backendLogGroup      : "/aws/ecs/dev-backend-task"
    cloudFrontDomain     : "d1234567890abc.cloudfront.net"
    cloudFrontUrl        : "https://d1234567890abc.cloudfront.net"
    databaseEndpoint     : "dev-autoscaling-context-aurora.cluster-xyz.us-east-1.rds.amazonaws.com"
    dashboardName        : "dev-autoscaling-context-dashboard"
    ecsClusterName       : "dev-autoscaling-context-cluster"
    snsTopicArn          : "arn:aws:sns:us-east-1:123456789012:dev-infra-alerts"

Resources:
    + 42 created

Duration: 18m30s
```

### 9. Capturar Outputs

```bash
# Guardar outputs en variables
ALB_DNS=$(pulumi stack output albDnsName)
ALB_URL=$(pulumi stack output albUrl)
CF_URL=$(pulumi stack output cloudFrontUrl)
CLUSTER=$(pulumi stack output ecsClusterName)
DASHBOARD=$(pulumi stack output dashboardName)
SNS_TOPIC=$(pulumi stack output snsTopicArn)
DB_ENDPOINT=$(pulumi stack output databaseEndpoint)
LOG_GROUP=$(pulumi stack output backendLogGroup)

echo "ALB URL: $ALB_URL"
echo "CloudFront URL: $CF_URL"
echo "Dashboard: $DASHBOARD"
```

---

## Parámetros Efectivos

| Parámetro            | Valor              | Descripción                          |
|----------------------|--------------------|--------------------------------------|
| `projectName`        | autoscaling-context| Prefijo de todos los recursos        |
| `environment`        | dev                | Ambiente de despliegue               |
| `aws:region`         | us-east-1          | Región AWS                           |
| `cidr`               | 10.0.0.0/16        | CIDR de la VPC                       |
| `natGateways`        | 1                  | NAT Gateways (cost-optimized dev)    |
| `albIdleTimeout`     | 60                 | ALB idle timeout (segundos)          |
| `minTasks`           | 1                  | Mínimo de tareas ECS                 |
| `maxTasks`           | 4                  | Máximo de tareas ECS                 |
| `cpuTarget`          | 60                 | % CPU objetivo autoscaling           |
| `reqPerTarget`       | 700                | Req/min por target autoscaling       |
| `auroraMinACU`       | 0.5                | Aurora min capacity units            |
| `auroraMaxACU`       | 4                  | Aurora max capacity units            |
| `logRetentionDays`   | 14                 | Días retención logs CloudWatch       |
| `dbName`             | appdb              | Nombre base de datos                 |
| `dbUsername`         | appuser            | Usuario base de datos                |
| `domainName`         | (vacío)            | Sin Route53 en esta ejecución        |
| `jwtSecret`          | (secret)           | Generado aleatoriamente              |
| `dbPassword`         | (secret)           | Generado aleatoriamente              |

---

## Validaciones Post-Deploy

### 1. Health Check Backend

```bash
# HTTP (si no hay ACM cert configurado)
curl -i http://${ALB_DNS}/health

# Esperado:
# HTTP/1.1 200 OK
# {"status":"healthy","timestamp":"2025-01-01T12:00:00.000Z","database":"healthy"}
```

### 2. Dashboard CloudWatch

Acceder en AWS Console:
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=dev-autoscaling-context-dashboard
```

**Widgets esperados**:
- ECS CPUUtilization (avg, p95)
- ECS MemoryUtilization (avg, p95)
- ALB RequestCount
- ALB TargetResponseTime (avg, p95, p99)
- ALB HTTPCode_Target_4XX_Count
- ALB HTTPCode_Target_5XX_Count
- Aurora ServerlessDatabaseCapacity (ACUs)
- Aurora DatabaseConnections

### 3. Alarmas CloudWatch

```bash
# Listar alarmas
aws cloudwatch describe-alarms \
  --alarm-name-prefix dev-autoscaling-context \
  --region us-east-1

# Esperado: 5 alarmas en estado OK
# - dev-autoscaling-context-high-5xx-errors
# - dev-autoscaling-context-high-target-response-time
# - dev-autoscaling-context-high-ecs-cpu
# - dev-autoscaling-context-ecs-task-failures
# - dev-autoscaling-context-high-db-connections
```

### 4. ECS Tasks Running

```bash
aws ecs describe-services \
  --cluster ${CLUSTER} \
  --services dev-backend-svc \
  --region us-east-1 \
  --query 'services[0].[runningCount,desiredCount]'

# Esperado: [1, 1] (minTasks)
```

### 5. Aurora Status

```bash
aws rds describe-db-clusters \
  --db-cluster-identifier dev-autoscaling-context-aurora \
  --region us-east-1 \
  --query 'DBClusters[0].[Status,ServerlessV2ScalingConfiguration]'

# Esperado:
# [
#   "available",
#   {
#     "MinCapacity": 0.5,
#     "MaxCapacity": 4.0
#   }
# ]
```

### 6. Logs Backend

```bash
# Ver logs en tiempo real
aws logs tail ${LOG_GROUP} --follow --region us-east-1

# Esperado: Logs de Uvicorn/FastAPI
# INFO:     Started server process [1]
# INFO:     Waiting for application startup.
# INFO:     Application startup complete.
# INFO:     Uvicorn running on http://0.0.0.0:8000
```

---

## Test de Autoscaling

### Test 1: Autoscaling por CPU

```bash
# Terminal 1: Monitorear tasks
watch -n 5 "aws ecs describe-services \
  --cluster ${CLUSTER} \
  --services dev-backend-svc \
  --region us-east-1 \
  --query 'services[0].[runningCount,desiredCount]'"

# Terminal 2: Generar carga (requiere 'hey' instalado)
# https://github.com/rakyll/hey
hey -z 5m -c 100 -q 50 http://${ALB_DNS}/health

# Observar en Terminal 1:
# Inicio: [1, 1]
# Después de ~2-3min: [2, 2] o [3, 3]
# Al finalizar carga (después de cooldown): vuelve a [1, 1]
```

**Esperado**:
- Scale-out cuando CPU > 60% por 1 minuto
- Scale-in cuando CPU < 60% por 3 minutos (cooldown)
- Max tasks: 4

### Test 2: Autoscaling por Request Count

```bash
# Generar alto volumen de requests
hey -z 5m -c 200 -q 100 http://${ALB_DNS}/health

# Esperado: Scaling cuando requests/min/task > 700
```

### Test 3: Aurora Autoscaling

```bash
# Monitorear ACUs en uso
watch -n 30 "aws cloudwatch get-metric-statistics \
  --namespace AWS/RDS \
  --metric-name ServerlessDatabaseCapacity \
  --dimensions Name=DBClusterIdentifier,Value=dev-autoscaling-context-aurora \
  --start-time \$(date -u -d '10 minutes ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time \$(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Average \
  --region us-east-1 \
  --query 'Datapoints[-1].Average'"

# Esperado: Entre 0.5 y 4.0 ACUs según carga
```

---

## Test de Alarmas

### Simular 5xx Errors

1. Modificar temporalmente `app/backend/app/routes/health.py`:

```python
from fastapi import HTTPException
import random

@router.get("/health")
async def health():
    if random.random() < 0.3:  # 30% errores
        raise HTTPException(status_code=500, detail="Simulated error")
    return {"status": "healthy"}
```

2. Rebuild y redeploy:

```bash
cd app/backend
docker build -t ${BACKEND_REPO}:error-test .
docker push ${BACKEND_REPO}:error-test

# Force new deployment
aws ecs update-service \
  --cluster ${CLUSTER} \
  --service dev-backend-svc \
  --force-new-deployment \
  --region us-east-1

# Esperar ~2 minutos
sleep 120
```

3. Generar tráfico:

```bash
hey -z 5m -c 50 http://${ALB_DNS}/health
```

4. Verificar alarma:

```bash
aws cloudwatch describe-alarms \
  --alarm-names dev-autoscaling-context-high-5xx-errors \
  --region us-east-1 \
  --query 'MetricAlarms[0].StateValue'

# Esperado: "ALARM" (después de ~5 minutos con >10 errores 5xx)
```

5. Suscribirse a SNS para recibir notificaciones:

```bash
aws sns subscribe \
  --topic-arn ${SNS_TOPIC} \
  --protocol email \
  --notification-endpoint tu@email.com \
  --region us-east-1

# Confirmar en el email recibido
```

---

## Operación

### Redeploy Backend

```bash
# Opción 1: Build local y push a ECR
cd app/backend
docker build -t autoscaling-context-backend:$(date +%Y%m%d) .
docker tag autoscaling-context-backend:$(date +%Y%m%d) ${BACKEND_REPO}:latest
docker push ${BACKEND_REPO}:latest

# Force new deployment en ECS
aws ecs update-service \
  --cluster ${CLUSTER} \
  --service dev-backend-svc \
  --force-new-deployment \
  --region us-east-1

# Opción 2: Via Pulumi (si cambió código infra)
cd ../../pulumi
pulumi up --yes
```

### Redeploy Frontend

```bash
# Build frontend
cd app/frontend
npm ci
npm run build

# Obtener bucket name
BUCKET=$(cd ../../pulumi && pulumi stack output frontendBucketName)

# Sync a S3
aws s3 sync dist/ s3://${BUCKET}/ --delete --region us-east-1

# Invalidar CloudFront
CF_DIST_ID=$(cd ../../pulumi && pulumi stack output cloudFrontDistributionId)
aws cloudfront create-invalidation \
  --distribution-id ${CF_DIST_ID} \
  --paths "/*" \
  --region us-east-1

# Esperar invalidación
aws cloudfront wait invalidation-completed \
  --distribution-id ${CF_DIST_ID} \
  --id <INVALIDATION_ID>
```

### Ver Métricas en Tiempo Real

```bash
# CPU del servicio ECS
aws cloudwatch get-metric-statistics \
  --namespace AWS/ECS \
  --metric-name CPUUtilization \
  --dimensions Name=ClusterName,Value=${CLUSTER} Name=ServiceName,Value=dev-backend-svc \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Average Maximum \
  --region us-east-1

# Request count del ALB
aws cloudwatch get-metric-statistics \
  --namespace AWS/ApplicationELB \
  --metric-name RequestCount \
  --dimensions Name=LoadBalancer,Value=$(pulumi stack output albArn | sed 's/.*loadbalancer\///') \
  --start-time $(date -u -d '1 hour ago' +%Y-%m-%dT%H:%M:%S) \
  --end-time $(date -u +%Y-%m-%dT%H:%M:%S) \
  --period 300 \
  --statistics Sum \
  --region us-east-1
```

### Seed Database

```bash
# Obtener DATABASE_URL desde Secrets Manager
DB_SECRET_ARN=$(cd pulumi && pulumi stack output databaseSecretArn)
DB_CREDS=$(aws secretsmanager get-secret-value \
  --secret-id ${DB_SECRET_ARN} \
  --region us-east-1 \
  --query SecretString --output text)

DB_USER=$(echo $DB_CREDS | jq -r .username)
DB_PASS=$(echo $DB_CREDS | jq -r .password)

export DATABASE_URL="postgresql://${DB_USER}:${DB_PASS}@${DB_ENDPOINT}:5432/appdb"

# Ejecutar seed script
python scripts/seed_db.py

# Esperado:
# ✅ Created 2 users
# ✅ Created 3 media assets
# ✅ Created 3 jobs
#
# Test credentials:
#   Email: admin@example.com
#   Password: password123
```

---

## Troubleshooting

### Tasks ECS en STOPPED

```bash
# Ver razón del fallo
TASK_ARN=$(aws ecs list-tasks \
  --cluster ${CLUSTER} \
  --service-name dev-backend-svc \
  --region us-east-1 \
  --query 'taskArns[0]' --output text)

aws ecs describe-tasks \
  --cluster ${CLUSTER} \
  --tasks ${TASK_ARN} \
  --region us-east-1 \
  --query 'tasks[0].stopReason'

# Causas comunes:
# - "CannotPullContainerError": Verificar que imágenes existen en ECR
# - "ResourceInitializationError": Secrets Manager inaccesible (permisos IAM)
# - "Essential container exited": Ver logs para error de la app
```

**Fix para CannotPullContainerError**:

```bash
# Verificar que repos ECR existen
aws ecr describe-repositories \
  --repository-names dev-autoscaling-context-backend dev-autoscaling-context-frontend \
  --region us-east-1

# Si no existen imágenes, hacer push
cd app/backend
docker build -t ${BACKEND_REPO}:latest .
docker push ${BACKEND_REPO}:latest
```

### Aurora No Conecta

```bash
# Verificar security group permite tráfico desde ECS
SG_AURORA=$(aws rds describe-db-clusters \
  --db-cluster-identifier dev-autoscaling-context-aurora \
  --region us-east-1 \
  --query 'DBClusters[0].VpcSecurityGroups[0].VpcSecurityGroupId' --output text)

aws ec2 describe-security-groups \
  --group-ids ${SG_AURORA} \
  --region us-east-1 \
  --query 'SecurityGroups[0].IpPermissions'

# Debe tener ingress desde SG del ECS service
```

### Logs No Aparecen

```bash
# Verificar log group existe
aws logs describe-log-groups \
  --log-group-name-prefix /aws/ecs/dev-backend \
  --region us-east-1

# Verificar permisos IAM del task execution role
aws iam get-role \
  --role-name dev-ecs-task-execution-role \
  --query 'Role.AssumeRolePolicyDocument'

# Ver políticas adjuntas
aws iam list-attached-role-policies \
  --role-name dev-ecs-task-execution-role
```

### CloudFront 403

```bash
# Verificar Origin Access Control
aws cloudfront get-distribution \
  --id ${CF_DIST_ID} \
  --region us-east-1 \
  --query 'Distribution.DistributionConfig.Origins[0].OriginAccessControlId'

# Verificar bucket policy
aws s3api get-bucket-policy \
  --bucket ${BUCKET} \
  --region us-east-1

# Si falta, aplicar política que permita CloudFront OAC
```

### ACM Certificate (si se configura dominio)

Si en el futuro se configura `domainName`:

```bash
# Crear certificado ACM en us-east-1
aws acm request-certificate \
  --domain-name api.tudominio.com \
  --validation-method DNS \
  --region us-east-1

# Obtener records de validación
aws acm describe-certificate \
  --certificate-arn <CERT_ARN> \
  --region us-east-1 \
  --query 'Certificate.DomainValidationOptions[0].ResourceRecord'

# Crear record en Route53 para validación
# Luego configurar en Pulumi:
pulumi config set domainName api.tudominio.com
pulumi config set hostedZoneId Z123456789
pulumi up
```

---

## Costos y Limpieza

### Costos Estimados (24/7)

| Recurso              | Config         | Costo/mes (USD) |
|----------------------|----------------|-----------------|
| NAT Gateway          | 1 x $0.045/hr  | ~$32            |
| Aurora Serverless v2 | 0.5-4 ACUs     | ~$43-$345       |
| ECS Fargate          | 1-4 tasks      | ~$30-$120       |
| ALB                  | 1 ALB + LCUs   | ~$20-$40        |
| CloudFront           | <1TB transfer  | ~$10-$50        |
| S3 + Logs + ECR      | Varios         | ~$5             |
| **TOTAL DEV**        |                | **$140-$587**   |

### Reducir Costos en Dev

1. **Destruir fuera de horario**:
```bash
# 18:00 - Fin jornada
pulumi destroy --yes

# 09:00 - Recrear (15-20 min)
pulumi up --yes
```

Ahorro: ~70% (solo pagar 8-10 hrs/día)

2. **Reducir minTasks a 0** (requiere cold start):
```bash
pulumi config set minTasks 0
pulumi up
```

3. **Reducir Aurora caps**:
```bash
pulumi config set auroraMaxACU 1
pulumi up
```

### Limpieza Completa

```bash
# ⚠️ PELIGRO: Elimina toda la infraestructura

# 1. Backup datos críticos
pg_dump ${DATABASE_URL} > backup-$(date +%Y%m%d).sql
aws s3 sync s3://${BUCKET}/ ./frontend-backup/

# 2. Destruir recursos
cd pulumi
pulumi destroy --yes

# 3. Confirmar eliminación
# Pulumi creará snapshot final de Aurora automáticamente
# CloudFront puede tardar ~15 minutos en eliminarse completamente

# 4. Verificar que no quedan recursos
aws resourcegroupstaggingapi get-resources \
  --tag-filters Key=Environment,Values=dev \
  --region us-east-1
```

**Precauciones**:
- Aurora crea snapshot final antes de eliminar (configurable)
- S3 buckets deben estar vacíos (Pulumi tiene `forceDestroy: false` por defecto)
- CloudFront tarda ~15min en eliminarse
- NAT Gateway libera Elastic IP tras eliminación

---

## Cambios Aplicados Durante Esta Ejecución

### Scripts Creados/Ajustados

Todos los scripts ya estaban generados en la creación del repositorio:

1. **scripts/build_and_push.sh**: Build y push de imágenes Docker a ECR
2. **scripts/invalidate_cf.sh**: Invalidación de CloudFront
3. **scripts/seed_db.py**: Seed de base de datos con datos de prueba

### Health Check Implementado

El endpoint `/health` ya está implementado en `app/backend/app/routes/health.py`:

```python
@router.get("/health")
async def health(db: Session = Depends(get_db)):
    try:
        db.execute(text("SELECT 1"))
        db_status = "healthy"
    except Exception as e:
        db_status = f"unhealthy: {str(e)}"

    return {
        "status": "healthy" if db_status == "healthy" else "degraded",
        "timestamp": datetime.utcnow().isoformat(),
        "database": db_status,
    }
```

### Políticas de Autoscaling

Configuradas en `pulumi/src/ecs-backend.ts`:

1. **CPU Policy**: Target Tracking a 60%
2. **Request Count Policy**: Target Tracking a 700 req/min/target

Ambas políticas actúan simultáneamente (la que se dispare primero escala).

### Observabilidad

Dashboard y alarmas ya configurados en `pulumi/src/observability.ts`:

- **Dashboard**: 8 widgets (ECS, ALB, Aurora)
- **Alarmas**: 5 alarmas con SNS
- **Log Groups**: Retention 14 días

---

## Outputs del Stack (Post-Deploy)

**Comando para ver todos los outputs**:
```bash
cd pulumi
pulumi stack output --json
```

**Outputs esperados**:

| Output                      | Descripción                              | Ejemplo                                          |
|-----------------------------|------------------------------------------|--------------------------------------------------|
| `albDnsName`                | DNS del ALB                              | dev-autoscaling-context-alb-xyz.us-east-1.elb... |
| `albUrl`                    | URL del ALB (HTTP)                       | http://dev-autoscaling-context-alb-xyz...        |
| `cloudFrontDomain`          | Dominio de CloudFront                    | d1234567890abc.cloudfront.net                    |
| `cloudFrontUrl`             | URL de CloudFront (HTTPS)                | https://d1234567890abc.cloudfront.net            |
| `cloudFrontDistributionId`  | ID de distribución CloudFront            | E1234567890ABC                                   |
| `databaseEndpoint`          | Endpoint del cluster Aurora              | dev-autoscaling-context-aurora.cluster-xyz...    |
| `databaseName`              | Nombre de la base de datos               | appdb                                            |
| `databaseSecretArn`         | ARN del secret de DB                     | arn:aws:secretsmanager:us-east-1:123...:secret  |
| `ecsClusterName`            | Nombre del cluster ECS                   | dev-autoscaling-context-cluster                  |
| `ecsServiceName`            | Nombre del servicio ECS                  | dev-backend-svc                                  |
| `backendLogGroup`           | Log group del backend                    | /aws/ecs/dev-backend-task                        |
| `frontendBucketName`        | Nombre del bucket S3                     | dev-autoscaling-context-frontend                 |
| `dashboardName`             | Nombre del dashboard CloudWatch          | dev-autoscaling-context-dashboard                |
| `snsTopicArn`               | ARN del tópico SNS de alarmas            | arn:aws:sns:us-east-1:123456789012:dev-infra-... |
| `backendRepoUrl`            | URL del repo ECR backend                 | 123456789012.dkr.ecr.us-east-1.amazonaws.com/... |
| `frontendRepoUrl`           | URL del repo ECR frontend                | 123456789012.dkr.ecr.us-east-1.amazonaws.com/... |

---

## Resumen del Estado Actual

### ✅ Completado

- Repositorio completo generado (56 archivos)
- Código de infraestructura Pulumi TypeScript (11 módulos)
- Aplicación backend FastAPI (8 archivos Python)
- Aplicación frontend Vue 3 (11 archivos TypeScript/Vue)
- CI/CD workflows GitHub Actions (2 workflows)
- Scripts auxiliares (3 scripts)
- Documentación consolidada (este README.md)

### ⚠️ Bloqueado

- **Despliegue real**: Requiere instalación de Pulumi CLI
- **Validaciones post-deploy**: Dependen de despliegue exitoso

### 🎯 Próximos Pasos

1. **Instalar Pulumi CLI** (ver sección al inicio)
2. **Ejecutar comandos de despliegue** (sección "Comandos de Despliegue")
3. **Validar autoscaling** (sección "Test de Autoscaling")
4. **Configurar SNS** para alarmas (sección "Test de Alarmas")
5. **Seed database** (sección "Operación")

---

## Referencias

- [Pulumi AWS Docs](https://www.pulumi.com/registry/packages/aws/)
- [Aurora Serverless v2](https://docs.aws.amazon.com/AmazonRDS/latest/AuroraUserGuide/aurora-serverless-v2.html)
- [ECS Autoscaling](https://docs.aws.amazon.com/AmazonECS/latest/developerguide/service-autoscaling.html)
- [CloudFront OAC](https://docs.aws.amazon.com/AmazonCloudFront/latest/DeveloperGuide/private-content-restricting-access-to-s3.html)

---

**Generado**: 2025-01-01
**Stack**: dev
**Region**: us-east-1
**Proyecto**: autoscaling-context
