# 📋 Comandos Completos - De Inicio a Fin (Para Informe)

Este documento contiene TODOS los comandos que necesitas ejecutar desde cero para desplegar, monitorear, demostrar autoscaling y destruir la infraestructura.

---

## 📑 Índice

1. [Pre-requisitos](#1-pre-requisitos)
2. [Despliegue de Infraestructura con Pulumi](#2-despliegue-de-infraestructura-con-pulumi)
3. [Configuración de kubectl](#3-configuración-de-kubectl)
4. [Verificación de Infraestructura](#4-verificación-de-infraestructura)
5. [Despliegue de Aplicación y HPA](#5-despliegue-de-aplicación-y-hpa)
6. [Configuración de CloudWatch](#6-configuración-de-cloudwatch)
7. [Monitoreo en Tiempo Real](#7-monitoreo-en-tiempo-real)
8. [Demo de Autoscaling (HPA)](#8-demo-de-autoscaling-hpa)
9. [Stress Test para Evidencia](#9-stress-test-para-evidencia)
10. [Captura de Evidencias](#10-captura-de-evidencias)
11. [Destrucción de Infraestructura](#11-destrucción-de-infraestructura)

---

## 1. Pre-requisitos

### 1.1 Verificar Herramientas Instaladas

```bash
# Verificar AWS CLI
aws --version

# Verificar Pulumi
pulumi version

# Verificar kubectl
kubectl version --client

# Verificar Docker (si vas a construir imágenes)
docker --version

# Verificar Node.js (para Pulumi TypeScript)
node --version
npm --version
```

**Resultado esperado:** Todas las herramientas instaladas con versiones recientes.

### 1.2 Configurar Credenciales AWS

```bash
# Verificar configuración AWS
aws sts get-caller-identity

# Si necesitas configurar:
aws configure
```

**Resultado esperado:** Debe mostrar tu Account ID (574436675706).

### 1.3 Clonar/Navegar al Proyecto

```bash
# Navegar al directorio del proyecto
cd C:\Users\gabri\Downloads\media-jobs

# O si estás en Linux/Mac:
cd /path/to/media-jobs

# Verificar estructura
ls -la
```

---

## 2. Despliegue de Infraestructura con Pulumi

### 2.1 Navegar a la Carpeta Pulumi

```bash
cd pulumi
```

### 2.2 Instalar Dependencias

```bash
# Instalar dependencias de Node.js
npm install
```

**Tiempo estimado:** 1-2 minutos

### 2.3 Configurar Stack de Pulumi

```bash
# Iniciar sesión en Pulumi (local backend)
pulumi login --local

# O usar Pulumi Cloud (si tienes cuenta)
pulumi login

# Seleccionar stack (o crear uno nuevo)
pulumi stack select dev

# Si el stack no existe, crear uno:
pulumi stack init dev
```

### 2.4 Configurar Variables de Entorno

```bash
# Configurar passphrase para el stack (si usas local backend)
export PULUMI_CONFIG_PASSPHRASE="dev-pulumi-secret"

# En Windows (PowerShell):
$env:PULUMI_CONFIG_PASSPHRASE="dev-pulumi-secret"

# En Windows (CMD):
set PULUMI_CONFIG_PASSPHRASE=dev-pulumi-secret
```

### 2.5 Configurar Parámetros del Stack

```bash
# Configurar región AWS
pulumi config set aws:region us-east-1

# Configurar nombre del cluster
pulumi config set clusterName dev-autoscaling-context

# Configurar contraseña de base de datos (genera una segura)
pulumi config set --secret dbPassword $(openssl rand -base64 32)

# En Windows (PowerShell):
$password = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 32 | % {[char]$_})
pulumi config set --secret dbPassword $password

# Configurar JWT secret
pulumi config set --secret jwtSecret $(openssl rand -base64 32)

# En Windows (PowerShell):
$jwt = -join ((48..57) + (65..90) + (97..122) | Get-Random -Count 32 | % {[char]$_})
pulumi config set --secret jwtSecret $jwt
```

### 2.6 Preview del Despliegue

```bash
# Ver qué recursos se crearán (sin crear nada aún)
pulumi preview
```

**Resultado esperado:** Lista de ~30-40 recursos que se crearán (VPC, EKS, RDS, etc.)

### 2.7 Desplegar Infraestructura

```bash
# Desplegar todos los recursos (ESTO TOMA 15-20 MINUTOS)
pulumi up --yes

# O de forma interactiva:
pulumi up
# (responde 'yes' cuando pregunte)
```

**⏰ Tiempo estimado:** 15-20 minutos

**Durante el despliegue verás:**
- ✅ VPC y subnets creándose
- ✅ EKS cluster iniciándose (~10 minutos)
- ✅ Node group creándose (~5 minutos)
- ✅ RDS database iniciándose (~5 minutos)
- ✅ IAM roles y políticas
- ✅ Security groups
- ✅ ECR repositories

### 2.8 Guardar Outputs

```bash
# Ver outputs del stack
pulumi stack output

# Guardar outputs importantes
pulumi stack output clusterName > ../cluster-info.txt
pulumi stack output kubeconfig > ../kubeconfig.yaml
pulumi stack output vpcId >> ../cluster-info.txt
pulumi stack output dbEndpoint >> ../cluster-info.txt

# Ver todos los outputs en formato JSON
pulumi stack output --json > ../outputs.json
```

### 2.9 Verificar Estado del Stack

```bash
# Ver recursos creados
pulumi stack

# Ver configuración
pulumi config

# Ver historial
pulumi history
```

---

## 3. Configuración de kubectl

### 3.1 Configurar kubeconfig para EKS

```bash
# Regresar al directorio raíz
cd ..

# Configurar kubectl para el cluster EKS
aws eks update-kubeconfig \
  --name dev-autoscaling-context-eks \
  --region us-east-1

# Verificar contexto
kubectl config current-context
```

**Resultado esperado:**
```
arn:aws:eks:us-east-1:574436675706:cluster/dev-autoscaling-context-eks
```

### 3.2 Verificar Conexión al Cluster

```bash
# Ver nodos del cluster
kubectl get nodes

# Ver pods del sistema
kubectl get pods -A

# Ver namespaces
kubectl get namespaces
```

**Resultado esperado:**
- 3-4 nodos en estado "Ready"
- Pods del sistema (kube-system) en estado "Running"

---

## 4. Verificación de Infraestructura

### 4.1 Verificar Cluster EKS

```bash
# Ver detalles del cluster
aws eks describe-cluster \
  --name dev-autoscaling-context-eks \
  --region us-east-1 \
  --query 'cluster.{Status:status,Version:version,Endpoint:endpoint}'

# Ver node group
aws eks describe-nodegroup \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --region us-east-1 \
  --query 'nodegroup.{Status:status,InstanceTypes:instanceTypes,DesiredSize:scalingConfig.desiredSize}'
```

### 4.2 Verificar RDS Database

```bash
# Ver estado de la base de datos
aws rds describe-db-instances \
  --db-instance-identifier dev-autoscaling-context-postgres \
  --region us-east-1 \
  --query 'DBInstances[0].{Status:DBInstanceStatus,Endpoint:Endpoint.Address,Engine:Engine,EngineVersion:EngineVersion}'
```

### 4.3 Verificar VPC y Networking

```bash
# Ver VPC
aws ec2 describe-vpcs \
  --filters "Name=tag:Name,Values=dev-autoscaling-context-vpc" \
  --region us-east-1 \
  --query 'Vpcs[0].{VpcId:VpcId,CidrBlock:CidrBlock,State:State}'

# Ver subnets
aws ec2 describe-subnets \
  --filters "Name=tag:Name,Values=*dev-autoscaling-context*" \
  --region us-east-1 \
  --query 'Subnets[].{SubnetId:SubnetId,AvailabilityZone:AvailabilityZone,CidrBlock:CidrBlock,Name:Tags[?Key==`Name`]|[0].Value}'
```

### 4.4 Verificar ECR Repositories

```bash
# Listar repositories
aws ecr describe-repositories \
  --region us-east-1 \
  --query 'repositories[?contains(repositoryName, `dev-autoscaling-context`)].{Name:repositoryName,URI:repositoryUri}'
```

### 4.5 Verificar Componentes de Kubernetes

```bash
# Ver addons instalados
aws eks describe-addon-versions \
  --kubernetes-version 1.28 \
  --region us-east-1 \
  --query 'addons[].addonName' | head -20

# Ver pods del sistema
kubectl get pods -n kube-system

# Verificar metrics-server (CRÍTICO para HPA)
kubectl get deployment metrics-server -n kube-system

# Verificar AWS Load Balancer Controller
kubectl get deployment aws-load-balancer-controller -n kube-system
```

**Resultado esperado:**
- ✅ metrics-server: 1/1 Ready
- ✅ aws-load-balancer-controller: 1/1 Ready (si fue desplegado)
- ✅ coredns: 2/2 Ready

### 4.6 Verificar Capacidad del Cluster

```bash
# Ver capacidad de nodos
kubectl describe nodes | grep -A 5 "Allocated resources"

# Ver métricas de nodos
kubectl top nodes

# Ver pods por nodo
kubectl get pods -A -o wide | awk '{print $8}' | sort | uniq -c
```

---

## 5. Despliegue de Aplicación y HPA

### 5.1 Crear Namespace

```bash
# Crear namespace para la aplicación
kubectl create namespace prodapp

# Verificar
kubectl get namespaces
```

### 5.2 Desplegar Aplicación con HPA

```bash
# Aplicar manifiestos
kubectl apply -f k8s/hpa-demo-complete.yaml

# Ver recursos creados
kubectl get all -n prodapp
```

**Resultado esperado:**
- ✅ Deployment: php-apache (1/1)
- ✅ Service: php-apache
- ✅ HPA: php-apache (1 réplica inicial)

### 5.3 Verificar Deployment

```bash
# Ver deployment
kubectl get deployment php-apache -n prodapp

# Ver detalles
kubectl describe deployment php-apache -n prodapp

# Ver pods
kubectl get pods -n prodapp -l app=php-apache

# Ver logs del pod
kubectl logs -l app=php-apache -n prodapp
```

### 5.4 Verificar HPA

```bash
# Ver HPA
kubectl get hpa -n prodapp

# Ver detalles del HPA
kubectl describe hpa php-apache -n prodapp

# Verificar métricas
kubectl top pods -n prodapp -l app=php-apache
```

**Resultado esperado:**
```
NAME         REFERENCE               TARGETS   MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   1%/50%    1         5         1          1m
```

### 5.5 Verificar Service

```bash
# Ver service
kubectl get service php-apache -n prodapp

# Ver endpoints
kubectl get endpoints php-apache -n prodapp

# Describir service
kubectl describe service php-apache -n prodapp
```

---

## 6. Configuración de CloudWatch

### 6.1 Habilitar Detailed Monitoring (Opcional)

```bash
# Obtener IDs de las instancias EC2 (nodos)
INSTANCE_IDS=$(aws ec2 describe-instances \
  --filters "Name=tag:kubernetes.io/cluster/dev-autoscaling-context-eks,Values=owned" \
  --region us-east-1 \
  --query 'Reservations[*].Instances[*].InstanceId' \
  --output text)

# Habilitar Detailed Monitoring (métricas cada 1 minuto)
aws ec2 monitor-instances \
  --instance-ids $INSTANCE_IDS \
  --region us-east-1

# Verificar
aws ec2 describe-instances \
  --instance-ids $INSTANCE_IDS \
  --region us-east-1 \
  --query 'Reservations[*].Instances[*].{InstanceId:InstanceId,Monitoring:Monitoring.State}'
```

### 6.2 Crear CloudWatch Dashboard

```bash
# Crear dashboard desde archivo JSON
aws cloudwatch put-dashboard \
  --dashboard-name EKS-Media-Jobs-Dashboard \
  --dashboard-body file://cloudwatch-dashboard-detailed.json \
  --region us-east-1

# Verificar
aws cloudwatch list-dashboards --region us-east-1
```

### 6.3 Crear Alarmas (Opcional)

```bash
# Alarma de CPU alta en nodos
aws cloudwatch put-metric-alarm \
  --alarm-name eks-node-cpu-high \
  --alarm-description "Alert when EKS node CPU > 80%" \
  --metric-name CPUUtilization \
  --namespace AWS/EC2 \
  --statistic Average \
  --period 300 \
  --threshold 80 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 2 \
  --region us-east-1

# Verificar alarmas
aws cloudwatch describe-alarms --region us-east-1
```

### 6.4 Verificar Log Groups

```bash
# Listar log groups
aws logs describe-log-groups \
  --region us-east-1 \
  --query 'logGroups[?contains(logGroupName, `eks`) || contains(logGroupName, `autoscaling`)].logGroupName'

# Ver streams de un log group
aws logs describe-log-streams \
  --log-group-name /aws/eks/dev-autoscaling-context-eks/cluster \
  --region us-east-1 \
  --max-items 5
```

---

## 7. Monitoreo en Tiempo Real

### 7.1 Configurar Terminales de Monitoreo

**Abre 4 terminales separadas:**

**Terminal 1: HPA Status**
```bash
watch -n 2 kubectl get hpa -n prodapp
```

**Terminal 2: Pods Status**
```bash
watch -n 2 'kubectl get pods -n prodapp -l app=php-apache -o wide'
```

**Terminal 3: Métricas de CPU/Memoria**
```bash
watch -n 2 'kubectl top pods -n prodapp -l app=php-apache && echo "" && kubectl top nodes'
```

**Terminal 4: Comandos de ejecución** (deja esta libre)

### 7.2 Ver Estado Baseline (ANTES del Load Test)

**En Terminal 4:**

```bash
echo "=== ESTADO BASELINE ==="
echo ""
echo "Timestamp:"
date
echo ""
echo "HPA:"
kubectl get hpa -n prodapp
echo ""
echo "Pods:"
kubectl get pods -n prodapp -l app=php-apache
echo ""
echo "CPU/Memoria Pods:"
kubectl top pods -n prodapp -l app=php-apache
echo ""
echo "CPU Nodos:"
kubectl top nodes
echo ""

# Guardar baseline para el informe
kubectl get hpa -n prodapp > baseline-hpa.txt
kubectl top nodes > baseline-nodes.txt
kubectl top pods -n prodapp > baseline-pods.txt
```

### 7.3 Abrir CloudWatch Dashboard

**En tu navegador:**

```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
```

**Configuración:**
- Rango de tiempo: "Last 15 minutes"
- Auto-refresh: ON (10 seconds)

---

## 8. Demo de Autoscaling (HPA)

### 8.1 Ejecutar Load Test

**En Terminal 4:**

```bash
# Ejecutar load test
kubectl apply -f k8s/hpa-demo-complete.yaml

# Ver jobs creados
kubectl get jobs -n prodapp

# Ver pods del load test
kubectl get pods -n prodapp -l app=load-generator
```

### 8.2 Observar el Escalamiento en Tiempo Real

**En las otras 3 terminales verás:**

**Terminal 1 (HPA):**
```
# Inicial:
TARGETS: 1%/50%    REPLICAS: 1

# Después de 30s:
TARGETS: 200%/50%  REPLICAS: 1  ← CPU alto detectado

# Después de 1min:
TARGETS: 180%/50%  REPLICAS: 3  ← Escalando

# Después de 2min:
TARGETS: 50%/50%   REPLICAS: 4  ← Carga balanceada
```

**Terminal 2 (Pods):**
```
# Inicial: 1 pod Running
# Escalando: 2-3 ContainerCreating
# Completo: 4 pods Running
```

**Terminal 3 (CPU):**
```
# Inicial: 1m CPU
# Alto: 200m CPU (pod sobrecargado)
# Balanceado: 50m CPU por pod (carga distribuida)
```

### 8.3 Capturar Eventos de Escalamiento

**En Terminal 4:**

```bash
# Ver eventos del HPA
kubectl describe hpa php-apache -n prodapp | grep -A 10 "Events:"

# Guardar para el informe
kubectl describe hpa php-apache -n prodapp > hpa-events-during-load.txt

# Ver eventos de los pods
kubectl get events -n prodapp --sort-by='.lastTimestamp' | tail -20

# Guardar
kubectl get events -n prodapp --sort-by='.lastTimestamp' > pod-events-during-load.txt
```

### 8.4 Capturar Métricas Durante el Pico

**Cada 30 segundos durante 3 minutos:**

```bash
# Minuto 1
echo "=== DURANTE LOAD TEST - Minuto 1 ===" >> load-test-metrics.txt
date >> load-test-metrics.txt
kubectl get hpa -n prodapp >> load-test-metrics.txt
kubectl top nodes >> load-test-metrics.txt
echo "" >> load-test-metrics.txt

# Esperar 30 segundos
sleep 30

# Minuto 1.5
echo "=== DURANTE LOAD TEST - Minuto 1.5 ===" >> load-test-metrics.txt
date >> load-test-metrics.txt
kubectl get hpa -n prodapp >> load-test-metrics.txt
kubectl get pods -n prodapp -l app=php-apache >> load-test-metrics.txt
echo "" >> load-test-metrics.txt

# Repetir cada 30 segundos...
```

### 8.5 Esperar el Scale Down

```bash
# El load test dura 3 minutos
# Después, el HPA espera 60 segundos (stabilization window)
# Luego escala hacia abajo

# Monitorear el scale down
watch -n 5 'kubectl get hpa -n prodapp && echo "" && kubectl get pods -n prodapp -l app=php-apache'

# Después de ~5 minutos total, capturar estado final
echo "=== DESPUÉS DEL LOAD TEST - Scale Down ===" >> load-test-metrics.txt
date >> load-test-metrics.txt
kubectl get hpa -n prodapp >> load-test-metrics.txt
kubectl get pods -n prodapp -l app=php-apache >> load-test-metrics.txt
kubectl top nodes >> load-test-metrics.txt
```

---

## 9. Stress Test para Evidencia

### 9.1 Limpiar Load Test Anterior

```bash
# Eliminar job anterior
kubectl delete job load-generator -n prodapp

# Verificar limpieza
kubectl get jobs -n prodapp
```

### 9.2 Ejecutar Stress Test Agresivo

```bash
# Ejecutar stress test (genera MUCHA carga de CPU)
kubectl apply -f k8s/stress-test-aggressive.yaml

# Verificar inicio
kubectl get jobs -n prodapp
kubectl get pods -n prodapp -l app=cpu-stress
```

### 9.3 Monitorear Stress Test

```bash
# Guardar timestamp de inicio
echo "=== STRESS TEST INICIADO ===" > stress-test-log.txt
date >> stress-test-log.txt
echo "" >> stress-test-log.txt

# Monitorear cada minuto durante 5 minutos
for i in 1 2 3 4 5; do
  echo "=== Minuto $i/5 ===" >> stress-test-log.txt
  date >> stress-test-log.txt
  kubectl top nodes >> stress-test-log.txt
  kubectl top pods -n prodapp -l app=cpu-stress 2>/dev/null >> stress-test-log.txt
  echo "" >> stress-test-log.txt
  sleep 60
done

echo "=== STRESS TEST COMPLETADO ===" >> stress-test-log.txt
date >> stress-test-log.txt
```

### 9.4 Verificar Métricas de CloudWatch

```bash
# Obtener instancia ID de un nodo
INSTANCE_ID=$(aws ec2 describe-instances \
  --filters "Name=tag:kubernetes.io/cluster/dev-autoscaling-context-eks,Values=owned" \
  --region us-east-1 \
  --query 'Reservations[0].Instances[0].InstanceId' \
  --output text)

# Consultar métricas de CPU (últimos 15 minutos)
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=$INSTANCE_ID \
  --start-time $(date -u -d '15 minutes ago' '+%Y-%m-%dT%H:%M:%S') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') \
  --period 60 \
  --statistics Maximum,Average \
  --region us-east-1 \
  --output table > cloudwatch-metrics.txt
```

---

## 10. Captura de Evidencias

### 10.1 Capturas de Estado Final

```bash
# Crear directorio para evidencias
mkdir -p evidencias
cd evidencias

# Capturar estado del cluster
kubectl get nodes -o wide > cluster-nodes.txt
kubectl get pods -A -o wide > cluster-all-pods.txt
kubectl top nodes > cluster-cpu-memory.txt

# Capturar estado de la aplicación
kubectl get all -n prodapp > app-resources.txt
kubectl describe deployment php-apache -n prodapp > app-deployment.txt
kubectl describe hpa php-apache -n prodapp > app-hpa.txt
kubectl describe service php-apache -n prodapp > app-service.txt

# Capturar logs
kubectl logs -l app=php-apache -n prodapp --tail=100 > app-logs.txt

# Capturar eventos
kubectl get events -n prodapp --sort-by='.lastTimestamp' > app-events.txt
kubectl get events -n kube-system --sort-by='.lastTimestamp' | tail -50 > system-events.txt
```

### 10.2 Capturas de Infraestructura

```bash
# Información del cluster EKS
aws eks describe-cluster \
  --name dev-autoscaling-context-eks \
  --region us-east-1 > eks-cluster-info.json

# Información del node group
aws eks describe-nodegroup \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --region us-east-1 > eks-nodegroup-info.json

# Información de RDS
aws rds describe-db-instances \
  --db-instance-identifier dev-autoscaling-context-postgres \
  --region us-east-1 > rds-info.json

# Información de VPC
aws ec2 describe-vpcs \
  --filters "Name=tag:Name,Values=dev-autoscaling-context-vpc" \
  --region us-east-1 > vpc-info.json

# Información de Security Groups
aws ec2 describe-security-groups \
  --filters "Name=tag:Name,Values=*dev-autoscaling-context*" \
  --region us-east-1 > security-groups.json
```

### 10.3 Métricas de CloudWatch

```bash
# Obtener IDs de todas las instancias
INSTANCE_IDS=$(aws ec2 describe-instances \
  --filters "Name=tag:kubernetes.io/cluster/dev-autoscaling-context-eks,Values=owned" \
  --region us-east-1 \
  --query 'Reservations[*].Instances[*].InstanceId' \
  --output text)

# Para cada instancia, obtener métricas
for INSTANCE in $INSTANCE_IDS; do
  echo "Métricas para instancia: $INSTANCE" >> cloudwatch-all-metrics.txt
  aws cloudwatch get-metric-statistics \
    --namespace AWS/EC2 \
    --metric-name CPUUtilization \
    --dimensions Name=InstanceId,Value=$INSTANCE \
    --start-time $(date -u -d '1 hour ago' '+%Y-%m-%dT%H:%M:%S') \
    --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') \
    --period 60 \
    --statistics Average,Maximum \
    --region us-east-1 \
    --output table >> cloudwatch-all-metrics.txt
  echo "" >> cloudwatch-all-metrics.txt
done
```

### 10.4 Screenshots y Logs

**Desde tu terminal, haz screenshots de:**

1. **Terminal con HPA escalando**
   ```bash
   kubectl get hpa -n prodapp
   kubectl get pods -n prodapp -l app=php-apache
   kubectl top pods -n prodapp
   ```

2. **Terminal con CPU de nodos**
   ```bash
   kubectl top nodes
   ```

3. **CloudWatch Dashboard** (desde el navegador)

4. **EKS Console** (desde el navegador)
   ```
   https://console.aws.amazon.com/eks/home?region=us-east-1#/clusters/dev-autoscaling-context-eks
   ```

### 10.5 Generar Reporte Resumen

```bash
# Crear reporte consolidado
cat > reporte-resumen.txt << 'EOF'
================================================================================
                    REPORTE DE DESPLIEGUE Y AUTOSCALING
================================================================================

FECHA: $(date)
CLUSTER: dev-autoscaling-context-eks
REGIÓN: us-east-1

1. INFRAESTRUCTURA DESPLEGADA
================================================================================

$(kubectl get nodes)

2. APLICACIÓN Y HPA
================================================================================

$(kubectl get all -n prodapp)

3. ESTADO DEL HPA
================================================================================

$(kubectl describe hpa php-apache -n prodapp | grep -A 20 "Conditions")

4. EVENTOS DE ESCALAMIENTO
================================================================================

$(kubectl describe hpa php-apache -n prodapp | grep -A 10 "Events:")

5. MÉTRICAS FINALES
================================================================================

Nodos:
$(kubectl top nodes)

Pods:
$(kubectl top pods -n prodapp)

================================================================================
                              FIN DEL REPORTE
================================================================================
EOF

# Ver el reporte
cat reporte-resumen.txt
```

### 10.6 Comprimir Evidencias

```bash
# Regresar al directorio raíz
cd ..

# Comprimir todas las evidencias
tar -czf evidencias-$(date +%Y%m%d-%H%M%S).tar.gz evidencias/

# O en Windows (PowerShell):
Compress-Archive -Path evidencias -DestinationPath evidencias-$(Get-Date -Format 'yyyyMMdd-HHmmss').zip

# Listar el archivo creado
ls -lh evidencias-*.tar.gz
```

---

## 11. Destrucción de Infraestructura

### 11.1 Limpiar Recursos de Kubernetes (Opcional)

```bash
# Eliminar aplicación
kubectl delete -f k8s/hpa-demo-complete.yaml

# Eliminar namespace (esto elimina todos los recursos dentro)
kubectl delete namespace prodapp

# Verificar limpieza
kubectl get all -n prodapp
```

### 11.2 Eliminar Node Group (Si se creó manualmente)

```bash
# Si el node group fue creado fuera de Pulumi, eliminarlo primero
aws eks delete-nodegroup \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --region us-east-1

# Esperar a que se elimine (toma 5-10 minutos)
aws eks wait nodegroup-deleted \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --region us-east-1
```

### 11.3 Destruir con Pulumi

```bash
# Navegar a la carpeta de Pulumi
cd pulumi

# Ver qué recursos se eliminarán
pulumi destroy

# Confirmar y eliminar
pulumi destroy --yes

# O interactivo:
pulumi destroy
# (responde 'yes' cuando pregunte)
```

**⏰ Tiempo estimado:** 10-15 minutos

**Durante la destrucción verás:**
- ✅ Node group eliminándose
- ✅ EKS cluster eliminándose (~5-10 min)
- ✅ RDS database eliminándose (~5 min)
- ✅ NAT Gateway eliminándose
- ✅ VPC y subnets eliminándose
- ✅ Security groups eliminándose

### 11.4 Verificar Limpieza

```bash
# Verificar que el cluster fue eliminado
aws eks describe-cluster \
  --name dev-autoscaling-context-eks \
  --region us-east-1 2>&1

# Debe mostrar: "ResourceNotFoundException"

# Verificar que RDS fue eliminado
aws rds describe-db-instances \
  --db-instance-identifier dev-autoscaling-context-postgres \
  --region us-east-1 2>&1

# Debe mostrar: "DBInstanceNotFound"

# Verificar VPC
aws ec2 describe-vpcs \
  --filters "Name=tag:Name,Values=dev-autoscaling-context-vpc" \
  --region us-east-1

# Debe mostrar: vacío o no encontrado
```

### 11.5 Eliminar CloudWatch Dashboard (Opcional)

```bash
# Eliminar dashboard
aws cloudwatch delete-dashboards \
  --dashboard-names EKS-Media-Jobs-Dashboard \
  --region us-east-1

# Eliminar alarmas
aws cloudwatch delete-alarms \
  --alarm-names eks-node-cpu-high \
  --region us-east-1

# Verificar
aws cloudwatch list-dashboards --region us-east-1
aws cloudwatch describe-alarms --region us-east-1
```

### 11.6 Eliminar Log Groups (Opcional)

```bash
# Listar log groups
aws logs describe-log-groups \
  --log-group-name-prefix /aws/eks/dev-autoscaling-context \
  --region us-east-1

# Eliminar log groups (si existen)
aws logs delete-log-group \
  --log-group-name /aws/eks/dev-autoscaling-context-eks/cluster \
  --region us-east-1

# Eliminar otros log groups si existen
aws logs delete-log-group \
  --log-group-name /aws/ecs/dev-autoscaling-context-backend-task \
  --region us-east-1 2>/dev/null || echo "Log group no existe"
```

### 11.7 Limpiar Stack de Pulumi (Opcional)

```bash
# Si quieres eliminar el stack completamente
pulumi stack rm dev

# Confirmar con el nombre del stack cuando pregunte

# Verificar
pulumi stack ls
```

### 11.8 Limpieza Local

```bash
# Regresar al directorio raíz
cd ..

# Eliminar kubeconfig generado
rm -f kubeconfig.yaml

# Eliminar archivos de evidencias (si ya los guardaste)
rm -rf evidencias/
rm -f *.txt
rm -f *.json

# O mantenerlos para el informe
```

---

## 📊 Resumen de Comandos por Sección

### Para el Informe - Ejecuta en Orden:

```bash
# 1. DESPLIEGUE (20 minutos)
cd pulumi
npm install
pulumi login --local
export PULUMI_CONFIG_PASSPHRASE="dev-pulumi-secret"
pulumi stack select dev
pulumi config set aws:region us-east-1
pulumi up --yes

# 2. CONFIGURACIÓN (2 minutos)
cd ..
aws eks update-kubeconfig --name dev-autoscaling-context-eks --region us-east-1
kubectl get nodes
kubectl create namespace prodapp

# 3. DESPLIEGUE APLICACIÓN (2 minutos)
kubectl apply -f k8s/hpa-demo-complete.yaml
kubectl get all -n prodapp
kubectl get hpa -n prodapp

# 4. ESTADO BASELINE (1 minuto)
kubectl top nodes > baseline-nodes.txt
kubectl top pods -n prodapp > baseline-pods.txt
kubectl get hpa -n prodapp > baseline-hpa.txt

# 5. LOAD TEST (3-5 minutos)
kubectl apply -f k8s/hpa-demo-complete.yaml
# Observar escalamiento en tiempo real
watch -n 2 kubectl get hpa -n prodapp
# Capturar evidencias mientras corre

# 6. STRESS TEST (5 minutos)
kubectl delete job load-generator -n prodapp
kubectl apply -f k8s/stress-test-aggressive.yaml
watch -n 5 kubectl top nodes
# Capturar métricas cada minuto

# 7. CAPTURAR EVIDENCIAS (5 minutos)
mkdir evidencias
kubectl get all -n prodapp > evidencias/app-state.txt
kubectl describe hpa php-apache -n prodapp > evidencias/hpa-details.txt
kubectl top nodes > evidencias/final-metrics.txt
# Screenshots de terminales y CloudWatch

# 8. DESTRUCCIÓN (15 minutos)
kubectl delete namespace prodapp
cd pulumi
pulumi destroy --yes
cd ..
```

**Tiempo total estimado:** ~50-60 minutos

---

## 💡 Tips para el Informe

### Comandos Clave que DEBES Capturar:

1. **Antes del load test:**
   ```bash
   kubectl get hpa -n prodapp
   kubectl top nodes
   ```

2. **Durante el load test:**
   ```bash
   kubectl get hpa -n prodapp  # Mostrar REPLICAS aumentando
   kubectl get pods -n prodapp # Mostrar pods creándose
   kubectl top pods -n prodapp # Mostrar CPU distribuyéndose
   ```

3. **Eventos de escalamiento:**
   ```bash
   kubectl describe hpa php-apache -n prodapp | grep -A 10 "Events:"
   ```

4. **Métricas finales:**
   ```bash
   kubectl top nodes
   kubectl get hpa -n prodapp
   ```

### Screenshots Importantes:

1. ✅ Terminal con HPA mostrando escalamiento (1→4 réplicas)
2. ✅ Terminal con kubectl top nodes mostrando CPU
3. ✅ CloudWatch Dashboard con gráficos de CPU
4. ✅ EKS Console mostrando nodos y pods
5. ✅ Pulumi up completado exitosamente
6. ✅ Pulumi destroy completado

### Evidencias para Incluir en el Informe:

- `baseline-*.txt` - Estado inicial
- `load-test-metrics.txt` - Métricas durante el test
- `evidencias/` - Todos los archivos de estado
- Screenshots de terminales
- Screenshots de CloudWatch
- `reporte-resumen.txt` - Resumen consolidado

---

## 🔗 URLs Importantes

### CloudWatch Dashboard
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
```

### EKS Cluster Console
```
https://console.aws.amazon.com/eks/home?region=us-east-1#/clusters/dev-autoscaling-context-eks
```

### EC2 Instances
```
https://console.aws.amazon.com/ec2/home?region=us-east-1#Instances:
```

### RDS Databases
```
https://console.aws.amazon.com/rds/home?region=us-east-1#databases:
```

---

## 📋 Checklist Final

Antes de entregar tu informe, verifica que tienes:

- [ ] Outputs de `pulumi up` (creación de infraestructura)
- [ ] Estado baseline (`kubectl get hpa`, `kubectl top nodes`)
- [ ] Evidencia de escalamiento (HPA de 1→4 réplicas)
- [ ] Métricas de CPU durante el test
- [ ] Eventos de escalamiento (`kubectl describe hpa`)
- [ ] Screenshots de terminales mostrando escalamiento
- [ ] Screenshots de CloudWatch Dashboard
- [ ] Logs de los pods
- [ ] Outputs de `pulumi destroy` (destrucción)
- [ ] Archivo comprimido con todas las evidencias

---

**Última actualización:** 2025-11-05
**Tiempo total estimado:** 50-60 minutos
**Cluster:** dev-autoscaling-context-eks
**Región:** us-east-1

**¡Éxito con tu informe! 🚀**
