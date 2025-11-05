# ============================================================================
# SCRIPT DE DEMO - AUTOSCALING EN EKS (PowerShell)
# ============================================================================
# Este script ejecuta una demostración completa de autoscaling con HPA
# y muestra las métricas en tiempo real
# ============================================================================

$ErrorActionPreference = "Stop"

# Configuración
$CLUSTER_NAME = "dev-autoscaling-context-eks"
$REGION = "us-east-1"
$NAMESPACE = "prodapp"

# ============================================================================
# FUNCIONES
# ============================================================================

function Print-Header {
    param([string]$Message)
    Write-Host ""
    Write-Host "============================================================================" -ForegroundColor Blue
    Write-Host $Message -ForegroundColor Blue
    Write-Host "============================================================================" -ForegroundColor Blue
    Write-Host ""
}

function Print-Info {
    param([string]$Message)
    Write-Host "✓ $Message" -ForegroundColor Green
}

function Print-Warning {
    param([string]$Message)
    Write-Host "⚠ $Message" -ForegroundColor Yellow
}

function Print-Error {
    param([string]$Message)
    Write-Host "✗ $Message" -ForegroundColor Red
}

function Wait-ForInput {
    Write-Host ""
    Write-Host "Presiona ENTER para continuar..." -ForegroundColor Yellow
    Read-Host
}

# ============================================================================
# PASO 1: VERIFICACIÓN INICIAL
# ============================================================================

Print-Header "PASO 1: VERIFICACIÓN INICIAL"

Print-Info "Verificando configuración de kubectl..."
try {
    kubectl config current-context | Out-Null
    Print-Info "kubectl configurado correctamente"
} catch {
    Print-Error "kubectl no está configurado"
    Print-Info "Ejecuta: aws eks update-kubeconfig --name $CLUSTER_NAME --region $REGION"
    exit 1
}

Print-Info "Verificando cluster EKS..."
try {
    $CLUSTER_STATUS = aws eks describe-cluster --name $CLUSTER_NAME --region $REGION --query 'cluster.status' --output text 2>$null
    if ($CLUSTER_STATUS -ne "ACTIVE") {
        Print-Error "Cluster no está ACTIVE (estado: $CLUSTER_STATUS)"
        exit 1
    }
    Print-Info "Cluster EKS: $CLUSTER_STATUS"
} catch {
    Print-Error "Error al verificar cluster"
    exit 1
}

Print-Info "Verificando nodos..."
$NODE_COUNT = (kubectl get nodes --no-headers 2>$null | Measure-Object).Count
Print-Info "Nodos disponibles: $NODE_COUNT"
kubectl get nodes

Print-Info "Verificando metrics-server..."
$METRICS_STATUS = kubectl get deployment metrics-server -n kube-system -o jsonpath='{.status.availableReplicas}' 2>$null
if ([int]$METRICS_STATUS -lt 1) {
    Print-Warning "metrics-server no está disponible. HPA puede no funcionar correctamente."
} else {
    Print-Info "metrics-server: OK"
}

Wait-ForInput

# ============================================================================
# PASO 2: DESPLEGAR APLICACIÓN
# ============================================================================

Print-Header "PASO 2: DESPLEGAR APLICACIÓN Y HPA"

Print-Info "Creando namespace $NAMESPACE (si no existe)..."
kubectl create namespace $NAMESPACE 2>$null
if ($LASTEXITCODE -ne 0) {
    Print-Warning "Namespace ya existe"
}

Print-Info "Desplegando aplicación php-apache con HPA..."
kubectl apply -f k8s/hpa-demo-complete.yaml

Print-Info "Esperando a que el pod esté Running (30 segundos)..."
Start-Sleep -Seconds 30

Print-Info "Estado actual:"
Write-Host ""
Write-Host "HPA:"
kubectl get hpa -n $NAMESPACE
Write-Host ""
Write-Host "Pods:"
kubectl get pods -n $NAMESPACE -l app=php-apache
Write-Host ""
Write-Host "Deployment:"
kubectl get deployment php-apache -n $NAMESPACE

Wait-ForInput

# ============================================================================
# PASO 3: ESTADO BASELINE
# ============================================================================

Print-Header "PASO 3: ESTADO BASELINE (ANTES DEL LOAD TEST)"

Write-Host "HPA Status:"
kubectl get hpa -n $NAMESPACE
Write-Host ""

Write-Host "Pods Status:"
kubectl get pods -n $NAMESPACE -l app=php-apache -o wide
Write-Host ""

Write-Host "CPU/Memoria de Pods:"
kubectl top pods -n $NAMESPACE -l app=php-apache 2>$null
if ($LASTEXITCODE -ne 0) {
    Print-Warning "Métricas aún no disponibles"
}
Write-Host ""

Write-Host "CPU de Nodos:"
kubectl top nodes
Write-Host ""

Print-Info "Estado baseline registrado"
Print-Warning "IMPORTANTE: Abre CloudWatch Dashboard AHORA en tu navegador:"
Write-Host "https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
Write-Host ""
Print-Warning "Configura:"
Write-Host "  - Rango de tiempo: 'Last 15 minutes'"
Write-Host "  - Auto-refresh: ON"

Wait-ForInput

# ============================================================================
# PASO 4: EJECUTAR STRESS TEST
# ============================================================================

Print-Header "PASO 4: EJECUTAR STRESS TEST AGRESIVO"

Print-Info "Limpiando jobs anteriores..."
kubectl delete job cpu-stress -n $NAMESPACE 2>$null
kubectl delete job load-generator -n $NAMESPACE 2>$null

Print-Info "Iniciando stress test agresivo..."
Print-Warning "Este test generará MUCHA carga de CPU durante 4 minutos"
kubectl apply -f k8s/stress-test-aggressive.yaml

Write-Host ""
Print-Info "Stress test iniciado!"
Write-Host ""
Print-Warning "AHORA ve a CloudWatch Dashboard y verás:"
Write-Host "  - CPU de nodos subir de ~1% a ~40-45%"
Write-Host "  - Network traffic aumentar"
Write-Host ""

Wait-ForInput

# ============================================================================
# PASO 5: MONITOREO EN TIEMPO REAL
# ============================================================================

Print-Header "PASO 5: MONITOREO EN TIEMPO REAL"

Print-Info "Monitoreando durante 4 minutos (el stress test dura 240 segundos)..."
Write-Host ""

for ($i = 1; $i -le 8; $i++) {
    Write-Host "=== Monitoreo $i/8 (cada 30s) ===" -ForegroundColor Blue
    Get-Date
    Write-Host ""

    Write-Host "HPA Status:"
    kubectl get hpa -n $NAMESPACE 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "No disponible"
    }
    Write-Host ""

    Write-Host "Stress Pods:"
    $STRESS_COUNT = (kubectl get pods -n $NAMESPACE -l app=cpu-stress --no-headers 2>$null | Measure-Object).Count
    Write-Host "Pods de stress test: $STRESS_COUNT"
    Write-Host ""

    Write-Host "CPU de Nodos:"
    kubectl top nodes 2>$null
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Métricas no disponibles"
    }
    Write-Host ""

    Write-Host "CPU de Stress Pods:"
    kubectl top pods -n $NAMESPACE -l app=cpu-stress 2>$null | Select-Object -First 5
    if ($LASTEXITCODE -ne 0) {
        Write-Host "Métricas cargando..."
    }
    Write-Host ""

    Write-Host "========================================" -ForegroundColor Blue
    Write-Host ""

    if ($i -lt 8) {
        Start-Sleep -Seconds 30
    }
}

# ============================================================================
# PASO 6: VERIFICAR RESULTADOS
# ============================================================================

Print-Header "PASO 6: VERIFICAR RESULTADOS"

Print-Info "Stress test completado. Verificando estado final..."
Write-Host ""

Write-Host "Jobs completados:"
kubectl get jobs -n $NAMESPACE
Write-Host ""

Write-Host "HPA Status:"
kubectl get hpa -n $NAMESPACE
Write-Host ""

Write-Host "Pods de php-apache:"
kubectl get pods -n $NAMESPACE -l app=php-apache
Write-Host ""

Write-Host "CPU de Nodos (post-test):"
kubectl top nodes
Write-Host ""

Print-Info "Verificando eventos de escalamiento del HPA..."
kubectl describe hpa php-apache -n $NAMESPACE | Select-String -Pattern "Events:" -Context 0,10
Write-Host ""

# ============================================================================
# PASO 7: CLOUDWATCH
# ============================================================================

Print-Header "PASO 7: VERIFICAR MÉTRICAS EN CLOUDWATCH"

Print-Warning "AHORA verifica CloudWatch Dashboard:"
Write-Host "https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
Write-Host ""

Print-Info "Deberías ver:"
Write-Host "  ✓ Pico de CPU en el widget 'EKS Nodes - CPU Utilization'"
Write-Host "  ✓ Incremento de ~1% a ~40-45% durante el test"
Write-Host "  ✓ Regreso a baseline (~1-2%) después del test"
Write-Host ""

Print-Warning "Si no ves datos:"
Write-Host "  1. Ajusta el rango de tiempo a 'Last 15 minutes'"
Write-Host "  2. Click en refresh (⟳)"
Write-Host "  3. Espera 5 minutos (CloudWatch tiene delay)"
Write-Host ""

Print-Info "Verificando métricas desde CLI..."
$INSTANCE_ID = "i-0445d8edf1ffb4fb4"
$START_TIME = (Get-Date).AddMinutes(-15).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss")
$END_TIME = (Get-Date).ToUniversalTime().ToString("yyyy-MM-ddTHH:mm:ss")

Write-Host "Consultando CloudWatch para nodo $INSTANCE_ID..."
aws cloudwatch get-metric-statistics `
  --namespace AWS/EC2 `
  --metric-name CPUUtilization `
  --dimensions Name=InstanceId,Value=$INSTANCE_ID `
  --start-time $START_TIME `
  --end-time $END_TIME `
  --period 60 `
  --statistics Maximum `
  --region $REGION `
  --output table 2>$null

if ($LASTEXITCODE -ne 0) {
    Print-Warning "Error al consultar CloudWatch (puede ser normal si hay delay)"
}

Write-Host ""

Wait-ForInput

# ============================================================================
# PASO 8: LIMPIEZA (OPCIONAL)
# ============================================================================

Print-Header "PASO 8: LIMPIEZA (OPCIONAL)"

Write-Host "¿Quieres limpiar los recursos de la demo?" -ForegroundColor Yellow
Write-Host "  1) Limpiar solo jobs completados (RECOMENDADO)"
Write-Host "  2) Limpiar todo (incluyendo php-apache y HPA)"
Write-Host "  3) No limpiar (mantener todo)"
Write-Host ""
$CLEANUP_OPTION = Read-Host "Opción (1/2/3)"

switch ($CLEANUP_OPTION) {
    "1" {
        Print-Info "Limpiando jobs completados..."
        kubectl delete job cpu-stress -n $NAMESPACE 2>$null
        kubectl delete job load-generator -n $NAMESPACE 2>$null
        Print-Info "Jobs eliminados"
    }
    "2" {
        Print-Warning "Eliminando TODOS los recursos de la demo..."
        kubectl delete -f k8s/hpa-demo-complete.yaml
        kubectl delete -f k8s/stress-test-aggressive.yaml 2>$null
        Print-Info "Recursos eliminados"
    }
    "3" {
        Print-Info "Recursos mantenidos"
    }
    default {
        Print-Warning "Opción no válida. No se limpió nada."
    }
}

# ============================================================================
# RESUMEN FINAL
# ============================================================================

Print-Header "DEMO COMPLETADA"

Write-Host "✓ Cluster verificado" -ForegroundColor Green
Write-Host "✓ Aplicación desplegada" -ForegroundColor Green
Write-Host "✓ HPA configurado" -ForegroundColor Green
Write-Host "✓ Stress test ejecutado" -ForegroundColor Green
Write-Host "✓ Métricas monitoreadas" -ForegroundColor Green
Write-Host ""

Print-Info "Recursos creados:"
Write-Host "  - Namespace: $NAMESPACE"
Write-Host "  - Deployment: php-apache"
Write-Host "  - Service: php-apache"
Write-Host "  - HPA: php-apache (Min: 1, Max: 5)"
Write-Host ""

Print-Info "Dashboard de CloudWatch:"
Write-Host "  https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
Write-Host ""

Print-Info "Comandos útiles para continuar:"
Write-Host "  # Ver HPA (actualización cada 2 segundos)"
Write-Host '  while ($true) { cls; kubectl get hpa -n prodapp; Start-Sleep -Seconds 2 }'
Write-Host ""
Write-Host "  # Ver pods"
Write-Host "  kubectl get pods -n $NAMESPACE -l app=php-apache"
Write-Host ""
Write-Host "  # Ejecutar otro stress test"
Write-Host "  kubectl apply -f k8s/stress-test-aggressive.yaml"
Write-Host ""
Write-Host "  # Ver métricas de CPU"
Write-Host "  kubectl top nodes"
Write-Host ""

Print-Info "Para más detalles, revisa:"
Write-Host "  - GUIA_COMPLETA_DEMO.md"
Write-Host "  - VER_INCREMENTO_PODS.md"
Write-Host "  - CLOUDWATCH_SETUP.md"
Write-Host ""

Write-Host "¡Demo completada exitosamente! 🚀" -ForegroundColor Green
Write-Host ""
