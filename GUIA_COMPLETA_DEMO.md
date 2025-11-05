# 🚀 Guía Completa - Demo de Autoscaling y Monitoreo en EKS

Esta guía te permitirá ejecutar todos los comandos desde tu terminal para desplegar, monitorear y hacer stress testing del cluster EKS con HPA (Horizontal Pod Autoscaler).

---

## 📋 Tabla de Contenidos

1. [Verificación Inicial](#1-verificación-inicial)
2. [Despliegue de la Aplicación](#2-despliegue-de-la-aplicación)
3. [Monitoreo Básico](#3-monitoreo-básico)
4. [Demo de HPA - Escalamiento Automático](#4-demo-de-hpa---escalamiento-automático)
5. [Stress Test Agresivo](#5-stress-test-agresivo)
6. [Visualización en CloudWatch](#6-visualización-en-cloudwatch)
7. [Comandos de Limpieza](#7-comandos-de-limpieza)
8. [Troubleshooting](#8-troubleshooting)

---

## 1. Verificación Inicial

### 1.1 Verificar Cluster EKS

```bash
# Ver estado del cluster
aws eks describe-cluster \
  --name dev-autoscaling-context-eks \
  --region us-east-1 \
  --query 'cluster.status'
```

**Resultado esperado:** `"ACTIVE"`

### 1.2 Configurar kubectl

```bash
# Configurar kubeconfig para el cluster
aws eks update-kubeconfig \
  --name dev-autoscaling-context-eks \
  --region us-east-1

# Verificar conexión
kubectl get nodes
```

**Resultado esperado:** Lista de 4 nodos con STATUS "Ready"

### 1.3 Ver Todos los Nodos

```bash
# Ver nodos con información detallada
kubectl get nodes -o wide

# Ver capacidad de recursos por nodo
kubectl top nodes
```

**Ejemplo de salida:**
```
NAME                           STATUS   ROLES    AGE   VERSION
ip-10-0-0-35.ec2.internal      Ready    <none>   5h    v1.28.15-eks-113cf36
ip-10-0-0-37.ec2.internal      Ready    <none>   5h    v1.28.15-eks-113cf36
ip-10-0-128-225.ec2.internal   Ready    <none>   11h   v1.28.15-eks-113cf36
ip-10-0-128-30.ec2.internal    Ready    <none>   1h    v1.28.15-eks-113cf36
```

### 1.4 Verificar Componentes del Sistema

```bash
# Ver todos los pods del sistema
kubectl get pods -n kube-system

# Verificar metrics-server (necesario para HPA)
kubectl get deployment metrics-server -n kube-system

# Verificar AWS Load Balancer Controller
kubectl get deployment aws-load-balancer-controller -n kube-system
```

**Componentes críticos que deben estar Running:**
- ✅ `metrics-server` (1/1 Ready)
- ✅ `aws-load-balancer-controller` (1/1 Ready)
- ✅ `coredns` (2/2 Ready)

---

## 2. Despliegue de la Aplicación

### 2.1 Crear Namespace para la Aplicación

```bash
# Crear namespace prodapp
kubectl create namespace prodapp

# Verificar que se creó
kubectl get namespaces
```

### 2.2 Desplegar la Aplicación de Demo (php-apache)

```bash
# Aplicar todos los recursos (Deployment, Service, HPA)
kubectl apply -f k8s/hpa-demo-complete.yaml

# Ver lo que se creó
kubectl get all -n prodapp
```

**Esto crea:**
- 📦 **Deployment:** `php-apache` (1 réplica inicial)
- 🌐 **Service:** `php-apache` (ClusterIP para comunicación interna)
- 📊 **HPA:** `php-apache` (Min: 1, Max: 5, Target CPU: 50%)

### 2.3 Verificar el Deployment

```bash
# Ver el deployment
kubectl get deployment php-apache -n prodapp

# Ver detalles del deployment
kubectl describe deployment php-apache -n prodapp

# Ver los pods creados
kubectl get pods -n prodapp -l app=php-apache
```

**Resultado esperado:**
```
NAME                         READY   UP-TO-DATE   AVAILABLE   AGE
php-apache                   1/1     1            1           30s

NAME                          READY   STATUS    RESTARTS   AGE
php-apache-5599fdf996-xxxxx   1/1     Running   0          30s
```

### 2.4 Verificar el HPA

```bash
# Ver el HPA
kubectl get hpa -n prodapp

# Ver detalles completos
kubectl describe hpa php-apache -n prodapp
```

**Resultado esperado:**
```
NAME         REFERENCE               TARGETS   MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   1%/50%    1         5         1          1m
```

**Significado:**
- `TARGETS`: CPU actual / CPU objetivo (1% / 50%)
- `MINPODS`: Mínimo 1 réplica siempre activa
- `MAXPODS`: Máximo 5 réplicas cuando hay carga
- `REPLICAS`: Réplicas actuales (1 en estado idle)

---

## 3. Monitoreo Básico

### 3.1 Ver Todos los Pods del Cluster

```bash
# Ver pods de todos los namespaces
kubectl get pods -A

# Ver pods con más detalle (nodo donde corren)
kubectl get pods -A -o wide

# Filtrar solo pods Running
kubectl get pods -A --field-selector=status.phase=Running
```

### 3.2 Ver Pods de la Aplicación

```bash
# Solo pods de prodapp namespace
kubectl get pods -n prodapp

# Con labels específicos
kubectl get pods -n prodapp -l app=php-apache

# Con watch (actualización automática cada 2 segundos)
watch -n 2 kubectl get pods -n prodapp -l app=php-apache
```

### 3.3 Ver Métricas de CPU y Memoria

```bash
# Métricas de nodos
kubectl top nodes

# Métricas de pods (todos)
kubectl top pods -A

# Métricas de pods de prodapp
kubectl top pods -n prodapp

# Ordenar por CPU
kubectl top pods -n prodapp --sort-by=cpu

# Ordenar por Memoria
kubectl top pods -n prodapp --sort-by=memory
```

**Ejemplo de salida:**
```
NAME                           CPU(cores)   CPU(%)   MEMORY(bytes)   MEMORY(%)
ip-10-0-0-35.ec2.internal      28m          1%       397Mi           75%
ip-10-0-0-37.ec2.internal      30m          1%       407Mi           77%
```

### 3.4 Ver el HPA en Tiempo Real

```bash
# Ver HPA actualizado cada 2 segundos
watch -n 2 kubectl get hpa -n prodapp

# O ver con más detalle
watch -n 2 'kubectl get hpa -n prodapp && echo && kubectl top pods -n prodapp -l app=php-apache'
```

### 3.5 Ver Eventos del Cluster

```bash
# Ver eventos recientes (últimos 50)
kubectl get events -n prodapp --sort-by='.lastTimestamp' | tail -50

# Ver eventos en tiempo real
kubectl get events -n prodapp -w

# Solo eventos de tipo Warning
kubectl get events -n prodapp --field-selector type=Warning
```

### 3.6 Ver Logs de Pods

```bash
# Logs de un pod específico (reemplaza <pod-name>)
kubectl logs <pod-name> -n prodapp

# Logs en tiempo real (follow)
kubectl logs -f <pod-name> -n prodapp

# Logs de todos los pods del deployment
kubectl logs -f deployment/php-apache -n prodapp

# Últimas 100 líneas
kubectl logs --tail=100 <pod-name> -n prodapp
```

---

## 4. Demo de HPA - Escalamiento Automático

Esta demo muestra cómo el HPA escala automáticamente los pods basándose en el uso de CPU.

### 4.1 Preparación - Abrir Terminales

Abre **3 terminales** para monitorear en paralelo:

**Terminal 1: HPA**
```bash
watch -n 2 kubectl get hpa -n prodapp
```

**Terminal 2: Pods**
```bash
watch -n 2 kubectl get pods -n prodapp -l app=php-apache
```

**Terminal 3: Métricas CPU**
```bash
watch -n 2 'kubectl top pods -n prodapp -l app=php-apache 2>&1 && echo && kubectl top nodes'
```

### 4.2 Ver Estado Inicial (Baseline)

En una **4ta terminal**, verifica el estado inicial:

```bash
echo "=== ESTADO INICIAL ==="
echo ""
echo "HPA:"
kubectl get hpa -n prodapp
echo ""
echo "Pods:"
kubectl get pods -n prodapp -l app=php-apache
echo ""
echo "CPU Nodos:"
kubectl top nodes
```

**Esperado:**
- HPA: 1 réplica, CPU ~1%
- Pods: 1 pod Running
- Nodos: CPU ~1-2%

### 4.3 Iniciar Load Test (Generar Carga)

```bash
# Aplicar el job de load testing
kubectl apply -f k8s/hpa-demo-complete.yaml
```

**Esto crea:**
- 3 pods `load-generator` que generan requests HTTP al servicio php-apache
- Duración: 3 minutos (180 segundos)

### 4.4 Observar el Escalamiento en Tiempo Real

**En las 3 terminales abiertas, verás:**

**T+0s:** Estado inicial
```
HPA: 1 réplica, CPU 1%
Pods: 1 pod Running
```

**T+15-30s:** HPA detecta carga alta
```
HPA: 1 réplica, CPU 200%/50%  ← CPU sobre el target!
Pods: 1 pod Running (CPU alto: 200m)
```

**T+30-60s:** HPA inicia scale up
```
HPA: 3-4 réplicas creándose
Pods: 1 Running, 2-3 ContainerCreating/Pending
```

**T+60-120s:** Pods distribuyen la carga
```
HPA: 4 réplicas, CPU 50-80%
Pods: 4 Running (CPU: ~50m cada uno)
```

**T+180s:** Load test termina
```
HPA: 4 réplicas, CPU 1-5%
Pods: 4 Running (CPU bajo)
```

**T+240s:** HPA espera stabilization window (60s)
```
HPA: Esperando antes de scale down
```

**T+300s:** HPA inicia scale down
```
HPA: 2-1 réplicas
Pods: Terminando pods extras
```

### 4.5 Ver Eventos de Escalamiento

```bash
# Ver eventos del HPA
kubectl describe hpa php-apache -n prodapp | grep -A 20 Events

# Ver eventos de los pods
kubectl get events -n prodapp --sort-by='.lastTimestamp' | grep -E "ScaledUp|ScaledDown|Scaled"
```

**Ejemplo de eventos:**
```
5m   Normal  ScaledUp  HPA  New size: 4; reason: cpu resource utilization (percentage of request) above target
8m   Normal  ScaledDown HPA New size: 1; reason: All metrics below target
```

### 4.6 Ver Historial de Réplicas

```bash
# Ver cambios en el número de réplicas
kubectl get replicaset -n prodapp

# Ver historial del deployment
kubectl rollout history deployment/php-apache -n prodapp
```

---

## 5. Stress Test Agresivo

Para ver un cambio **MÁS DRAMÁTICO** en las métricas de CloudWatch, usa el stress test agresivo que genera mucha más carga de CPU.

### 5.1 Eliminar Load Test Anterior (si existe)

```bash
# Limpiar jobs anteriores
kubectl delete job load-generator -n prodapp 2>/dev/null || echo "No load-generator job"
kubectl delete job cpu-stress -n prodapp 2>/dev/null || echo "No cpu-stress job"
```

### 5.2 Abrir CloudWatch Dashboard ANTES de Iniciar

**IMPORTANTE:** Abre CloudWatch ANTES de ejecutar el stress test para ver el incremento en tiempo real.

```bash
# Este comando solo imprime la URL
echo "Abre este link en tu navegador:"
echo "https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
echo ""
echo "Configuración recomendada:"
echo "  - Rango de tiempo: 'Last 15 minutes'"
echo "  - Auto-refresh: ON (click en el botón ⟳)"
```

### 5.3 Ejecutar Stress Test Agresivo

```bash
# Aplicar stress test
kubectl apply -f k8s/stress-test-aggressive.yaml

# Ver estado
kubectl get jobs -n prodapp
kubectl get pods -n prodapp -l app=cpu-stress
```

**Esto crea:**
- 4 pods `cpu-stress` con CPU intensivo
- Cada pod consume ~800m CPU (40% de un core)
- Duración: 4 minutos (240 segundos)

### 5.4 Monitorear el Stress Test

**Terminal 1: Ver CPU de Nodos (AQUÍ VERÁS EL INCREMENTO)**
```bash
watch -n 5 kubectl top nodes
```

**Terminal 2: Ver Pods del Stress Test**
```bash
watch -n 5 kubectl get pods -n prodapp -l app=cpu-stress
```

**Terminal 3: Ver Métricas de CPU de los Pods**
```bash
watch -n 5 kubectl top pods -n prodapp -l app=cpu-stress
```

**Esperado:**
- Nodos: CPU sube de ~1% a **40-45%** 🔥
- Pods cpu-stress: ~800m CPU cada uno
- Duración: 4 minutos, luego baja a baseline

### 5.5 Ver en CloudWatch (Durante el Stress Test)

1. **En tu navegador (CloudWatch Dashboard):**
   - Widget: "EKS Nodes - CPU Utilization (Real-time)"
   - Verás las líneas subir de ~1% a ~40-45%
   - Los 3-4 nodos mostrarán incremento simultáneo

2. **Ajustar para mejor visualización:**
   - Rango de tiempo: "Last 15 minutes"
   - Click en Auto-refresh (⟳)
   - Zoom: Click y arrastra sobre el periodo del test

### 5.6 Verificar Métricas desde CLI

```bash
# Ver métricas de CloudWatch desde la terminal
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=i-0445d8edf1ffb4fb4 \
  --start-time $(date -u -d '10 minutes ago' '+%Y-%m-%dT%H:%M:%S') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') \
  --period 60 \
  --statistics Maximum \
  --region us-east-1 \
  --output table
```

---

## 6. Visualización en CloudWatch

### 6.1 Abrir el Dashboard

**URL directa:**
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
```

**Navegación manual:**
1. AWS Console → CloudWatch
2. Panel izquierdo → Dashboards
3. Click en `EKS-Media-Jobs-Dashboard`

### 6.2 Configurar el Dashboard

**Ajustar rango de tiempo:**
- Click en selector de tiempo (esquina superior derecha)
- Opciones recomendadas:
  - **"Last 15 minutes"** - Para tests activos
  - **"Last 1 hour"** - Para ver tests recientes
  - **"Custom"** - Para periodo específico

**Habilitar auto-refresh:**
- Click en botón ⟳ (refresh)
- Selecciona: "10 seconds" o "1 minute"

### 6.3 Widgets del Dashboard

**Widget 1: EKS Nodes - CPU Utilization (Real-time)**
- **Qué muestra:** CPU de los 4 nodos EC2
- **Qué buscar:** Saltos de ~1% a ~40-45% durante stress tests
- **Líneas:** 4 líneas de colores (una por nodo)

**Widget 2: EKS Nodes - Network Traffic**
- **Qué muestra:** NetworkIn y NetworkOut de los nodos
- **Qué buscar:** Incremento de tráfico durante load tests

**Widget 3: RDS Database - Connections & CPU**
- **Qué muestra:** Conexiones a PostgreSQL y CPU de RDS
- **Qué buscar:** Conexiones activas y CPU de base de datos

### 6.4 Ver Métricas Específicas

**Para ver solo un nodo:**
1. Click en ⚙️ (settings) del widget
2. En "Metrics", desmarca las checkboxes de otros nodos
3. Deja solo el nodo que quieres ver
4. Click en "Update widget"

**IDs de los nodos:**
```
ip-10-0-128-225.ec2.internal  →  i-01ed17c9c3cfca72f
ip-10-0-0-37.ec2.internal     →  i-0445d8edf1ffb4fb4
ip-10-0-0-35.ec2.internal     →  i-00b674dbf11df4fdf
ip-10-0-128-30.ec2.internal   →  i-0513823709b00a99b
```

### 6.5 CloudWatch Metrics Explorer (Vista Alternativa)

```
URL: https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:
```

**Pasos:**
1. Click en "All metrics" → "EC2"
2. Click en "Per-Instance Metrics"
3. Busca: `CPUUtilization`
4. Selecciona las 4 instancias (checkboxes)
5. Ajusta rango de tiempo: "1h"

**Personalizar gráfico:**
- Tab "Graphed metrics"
- Cambiar "Statistic": Average, Maximum, etc.
- Cambiar "Period": 1 minute, 5 minutes
- Renombrar "Label" para identificar nodos

### 6.6 CloudWatch Logs (Logs de Aplicación)

```
URL: https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#logsV2:log-groups
```

**Log Groups disponibles:**
- `/aws/eks/dev-autoscaling-context-eks/cluster` - Control plane logs
- `/aws/containerinsights/dev-autoscaling-context-eks/application` - App logs (si Fluent Bit está instalado)

**Ver logs:**
1. Click en el log group
2. Selecciona un log stream
3. O usa "Logs Insights" para queries avanzadas

---

## 7. Comandos de Limpieza

### 7.1 Limpiar Jobs Completados

```bash
# Eliminar load-generator job
kubectl delete job load-generator -n prodapp

# Eliminar cpu-stress job
kubectl delete job cpu-stress -n prodapp

# Eliminar todos los jobs completados
kubectl delete jobs --field-selector status.successful=1 -n prodapp
```

### 7.2 Ver Pods Completados

```bash
# Ver todos los pods (incluyendo Completed)
kubectl get pods -n prodapp

# Eliminar pods completados manualmente
kubectl delete pod <pod-name> -n prodapp
```

### 7.3 Reiniciar HPA a Estado Inicial

```bash
# El HPA automáticamente volverá a 1 réplica después de 60s
# Para forzar scale down inmediato:
kubectl scale deployment php-apache --replicas=1 -n prodapp

# Verificar
kubectl get hpa -n prodapp
kubectl get pods -n prodapp -l app=php-apache
```

### 7.4 Eliminar Toda la Aplicación (Opcional)

```bash
# Eliminar todos los recursos de prodapp
kubectl delete -f k8s/hpa-demo-complete.yaml

# O eliminar el namespace completo
kubectl delete namespace prodapp
```

**⚠️ Advertencia:** Esto eliminará TODA la aplicación de demo. Solo hazlo si quieres empezar de cero.

---

## 8. Troubleshooting

### 8.1 HPA muestra "unknown" en TARGETS

**Problema:**
```
NAME         REFERENCE               TARGETS     MINPODS   MAXPODS   REPLICAS
php-apache   Deployment/php-apache   <unknown>/50%   1       5         0
```

**Causa:** metrics-server no está funcionando o los pods no tienen resource requests definidos.

**Solución:**
```bash
# Verificar metrics-server
kubectl get pods -n kube-system | grep metrics-server

# Si no está Running, reiniciarlo
kubectl rollout restart deployment metrics-server -n kube-system

# Verificar que los pods tengan resource requests
kubectl describe deployment php-apache -n prodapp | grep -A 5 "Requests"
```

**Debe mostrar:**
```
Requests:
  cpu:     100m
  memory:  128Mi
```

### 8.2 Pods en estado "Pending"

**Problema:**
```
NAME                          READY   STATUS    RESTARTS   AGE
php-apache-xxx-xxx            0/1     Pending   0          2m
```

**Causa:** No hay capacidad suficiente en los nodos (nodos llenos).

**Solución:**
```bash
# Ver por qué está Pending
kubectl describe pod <pod-name> -n prodapp

# Ver capacidad de nodos
kubectl describe nodes | grep -A 5 "Allocated resources"

# Opción 1: Escalar node group
aws eks update-nodegroup-config \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --scaling-config minSize=5,maxSize=6,desiredSize=5 \
  --region us-east-1

# Opción 2: Limpiar pods Completed
kubectl delete jobs --field-selector status.successful=1 -n prodapp
```

### 8.3 No veo métricas en CloudWatch

**Problema:** El dashboard de CloudWatch está vacío o no muestra datos.

**Soluciones:**

**1. Verificar rango de tiempo:**
```bash
# Asegúrate de que el rango sea reciente (Last 1 hour o Last 15 minutes)
```

**2. Verificar Detailed Monitoring:**
```bash
# Verificar si está habilitado
aws ec2 describe-instances \
  --instance-ids i-01ed17c9c3cfca72f \
  --region us-east-1 \
  --query 'Reservations[0].Instances[0].Monitoring.State'

# Debería mostrar: "enabled"
# Si muestra "disabled", habilitar:
aws ec2 monitor-instances \
  --instance-ids i-01ed17c9c3cfca72f i-0445d8edf1ffb4fb4 i-00b674dbf11df4fdf i-0513823709b00a99b \
  --region us-east-1
```

**3. Esperar 5 minutos:**
- CloudWatch tiene un delay de 1-5 minutos
- Ejecuta el stress test y espera 5 minutos antes de verificar

**4. Verificar métricas desde CLI:**
```bash
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=i-0445d8edf1ffb4fb4 \
  --start-time $(date -u -d '15 minutes ago' '+%Y-%m-%dT%H:%M:%S') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') \
  --period 60 \
  --statistics Average \
  --region us-east-1 \
  --output table
```

### 8.4 HPA no escala

**Problema:** HPA detecta carga alta (CPU > 50%) pero no crea nuevas réplicas.

**Verificaciones:**

```bash
# 1. Ver eventos del HPA
kubectl describe hpa php-apache -n prodapp | grep -A 10 Events

# 2. Ver si hay errores
kubectl get events -n prodapp --field-selector type=Warning

# 3. Verificar límites del HPA
kubectl get hpa php-apache -n prodapp -o yaml

# 4. Verificar capacidad del cluster
kubectl describe nodes | grep -A 5 "Allocated resources"
```

**Posibles causas:**
- ✅ Nodos llenos (no hay capacidad para más pods)
- ✅ HPA en periodo de stabilization (esperando 60s)
- ✅ MaxReplicas alcanzado

### 8.5 kubectl: command not found

**Problema:** El comando `kubectl` no está instalado o no está en el PATH.

**Solución:**
```bash
# Verificar si está instalado
which kubectl

# Si no está, instalar (Linux/Mac):
curl -LO "https://dl.k8s.io/release/$(curl -L -s https://dl.k8s.io/release/stable.txt)/bin/linux/amd64/kubectl"
chmod +x kubectl
sudo mv kubectl /usr/local/bin/

# Verificar instalación
kubectl version --client
```

### 8.6 watch: command not found (Windows)

**Problema:** El comando `watch` no existe en Windows.

**Solución 1: Usar PowerShell alternativa:**
```powershell
# En lugar de: watch -n 2 kubectl get pods -n prodapp
# Usa:
while ($true) { cls; kubectl get pods -n prodapp; Start-Sleep -Seconds 2 }
```

**Solución 2: Usar Git Bash:**
- Git Bash en Windows incluye `watch`
- Abre Git Bash en lugar de cmd o PowerShell

**Solución 3: Instalar via Chocolatey:**
```powershell
choco install gnuwin32-coreutils.install
```

---

## 🎯 Resumen de Comandos Principales

### Ver Estado General
```bash
kubectl get nodes                              # Ver nodos
kubectl get pods -A                            # Ver todos los pods
kubectl get hpa -n prodapp                     # Ver HPA
kubectl top nodes                              # CPU/Memoria de nodos
kubectl top pods -n prodapp                    # CPU/Memoria de pods
```

### Desplegar y Limpiar
```bash
kubectl apply -f k8s/hpa-demo-complete.yaml    # Desplegar app + HPA
kubectl delete job load-generator -n prodapp   # Limpiar load test
kubectl delete job cpu-stress -n prodapp       # Limpiar stress test
kubectl delete -f k8s/hpa-demo-complete.yaml   # Eliminar todo
```

### Load Testing
```bash
kubectl apply -f k8s/hpa-demo-complete.yaml    # Load test suave (HPA demo)
kubectl apply -f k8s/stress-test-aggressive.yaml  # Stress test agresivo (CloudWatch visible)
```

### Monitoreo en Tiempo Real
```bash
watch -n 2 kubectl get hpa -n prodapp                    # HPA
watch -n 2 kubectl get pods -n prodapp -l app=php-apache # Pods
watch -n 2 kubectl top nodes                             # CPU nodos
```

### CloudWatch
```bash
# Dashboard URL
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard

# Configuración recomendada:
# - Rango: "Last 15 minutes" o "Last 1 hour"
# - Auto-refresh: ON
```

---

## 📚 Archivos de Referencia

- `k8s/hpa-demo-complete.yaml` - Deployment + Service + HPA + Load test
- `k8s/stress-test-aggressive.yaml` - Stress test CPU intensivo
- `cloudwatch-dashboard-detailed.json` - Configuración del dashboard
- `CLOUDWATCH_SETUP.md` - Guía detallada de CloudWatch
- `DEPLOY_REPORT.md` - Reporte de infraestructura completa
- `MONITORING_GUIDE.md` - Guía de monitoreo

---

## 💡 Tips

1. **Siempre abre CloudWatch ANTES de ejecutar stress tests** para ver el incremento en tiempo real
2. **Usa múltiples terminales** con `watch` para monitorear HPA, pods y CPU simultáneamente
3. **Ajusta el rango de tiempo en CloudWatch** a "Last 15 minutes" para ver mejor los picos
4. **Espera 5 minutos después del stress test** para que CloudWatch procese todas las métricas
5. **Limpia jobs completados** regularmente para liberar capacidad en los nodos

---

**Última actualización:** 2025-11-03
**Autor:** Claude Code
**Cluster:** dev-autoscaling-context-eks
**Región:** us-east-1
