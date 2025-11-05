#!/bin/bash

# ============================================================================
# SCRIPT DE DEMO - AUTOSCALING EN EKS
# ============================================================================
# Este script ejecuta una demostración completa de autoscaling con HPA
# y muestra las métricas en tiempo real
# ============================================================================

set -e  # Salir si hay errores

# Colores para output
RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

# Configuración
CLUSTER_NAME="dev-autoscaling-context-eks"
REGION="us-east-1"
NAMESPACE="prodapp"

# ============================================================================
# FUNCIONES
# ============================================================================

print_header() {
    echo ""
    echo -e "${BLUE}============================================================================${NC}"
    echo -e "${BLUE}$1${NC}"
    echo -e "${BLUE}============================================================================${NC}"
    echo ""
}

print_info() {
    echo -e "${GREEN}✓${NC} $1"
}

print_warning() {
    echo -e "${YELLOW}⚠${NC} $1"
}

print_error() {
    echo -e "${RED}✗${NC} $1"
}

wait_for_input() {
    echo ""
    echo -e "${YELLOW}Presiona ENTER para continuar...${NC}"
    read
}

# ============================================================================
# PASO 1: VERIFICACIÓN INICIAL
# ============================================================================

print_header "PASO 1: VERIFICACIÓN INICIAL"

print_info "Verificando configuración de kubectl..."
if ! kubectl config current-context &> /dev/null; then
    print_error "kubectl no está configurado"
    print_info "Ejecuta: aws eks update-kubeconfig --name $CLUSTER_NAME --region $REGION"
    exit 1
fi
print_info "kubectl configurado correctamente"

print_info "Verificando cluster EKS..."
CLUSTER_STATUS=$(aws eks describe-cluster --name $CLUSTER_NAME --region $REGION --query 'cluster.status' --output text 2>/dev/null || echo "ERROR")
if [ "$CLUSTER_STATUS" != "ACTIVE" ]; then
    print_error "Cluster no está ACTIVE (estado: $CLUSTER_STATUS)"
    exit 1
fi
print_info "Cluster EKS: $CLUSTER_STATUS"

print_info "Verificando nodos..."
NODE_COUNT=$(kubectl get nodes --no-headers 2>/dev/null | wc -l)
print_info "Nodos disponibles: $NODE_COUNT"
kubectl get nodes

print_info "Verificando metrics-server..."
METRICS_STATUS=$(kubectl get deployment metrics-server -n kube-system -o jsonpath='{.status.availableReplicas}' 2>/dev/null || echo "0")
if [ "$METRICS_STATUS" -lt 1 ]; then
    print_warning "metrics-server no está disponible. HPA puede no funcionar correctamente."
else
    print_info "metrics-server: OK"
fi

wait_for_input

# ============================================================================
# PASO 2: DESPLEGAR APLICACIÓN
# ============================================================================

print_header "PASO 2: DESPLEGAR APLICACIÓN Y HPA"

print_info "Creando namespace $NAMESPACE (si no existe)..."
kubectl create namespace $NAMESPACE 2>/dev/null || print_warning "Namespace ya existe"

print_info "Desplegando aplicación php-apache con HPA..."
kubectl apply -f k8s/hpa-demo-complete.yaml

print_info "Esperando a que el pod esté Running (30 segundos)..."
sleep 30

print_info "Estado actual:"
echo ""
echo "HPA:"
kubectl get hpa -n $NAMESPACE
echo ""
echo "Pods:"
kubectl get pods -n $NAMESPACE -l app=php-apache
echo ""
echo "Deployment:"
kubectl get deployment php-apache -n $NAMESPACE

wait_for_input

# ============================================================================
# PASO 3: ESTADO BASELINE
# ============================================================================

print_header "PASO 3: ESTADO BASELINE (ANTES DEL LOAD TEST)"

echo "HPA Status:"
kubectl get hpa -n $NAMESPACE
echo ""

echo "Pods Status:"
kubectl get pods -n $NAMESPACE -l app=php-apache -o wide
echo ""

echo "CPU/Memoria de Pods:"
kubectl top pods -n $NAMESPACE -l app=php-apache 2>/dev/null || print_warning "Métricas aún no disponibles"
echo ""

echo "CPU de Nodos:"
kubectl top nodes
echo ""

print_info "Estado baseline registrado"
print_warning "IMPORTANTE: Abre CloudWatch Dashboard AHORA en tu navegador:"
echo "https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
echo ""
print_warning "Configura:"
echo "  - Rango de tiempo: 'Last 15 minutes'"
echo "  - Auto-refresh: ON"

wait_for_input

# ============================================================================
# PASO 4: EJECUTAR STRESS TEST
# ============================================================================

print_header "PASO 4: EJECUTAR STRESS TEST AGRESIVO"

print_info "Limpiando jobs anteriores..."
kubectl delete job cpu-stress -n $NAMESPACE 2>/dev/null || echo "No hay jobs previos"
kubectl delete job load-generator -n $NAMESPACE 2>/dev/null || echo "No hay jobs previos"

print_info "Iniciando stress test agresivo..."
print_warning "Este test generará MUCHA carga de CPU durante 4 minutos"
kubectl apply -f k8s/stress-test-aggressive.yaml

echo ""
print_info "Stress test iniciado!"
echo ""
print_warning "AHORA ve a CloudWatch Dashboard y verás:"
echo "  - CPU de nodos subir de ~1% a ~40-45%"
echo "  - Network traffic aumentar"
echo ""

wait_for_input

# ============================================================================
# PASO 5: MONITOREO EN TIEMPO REAL
# ============================================================================

print_header "PASO 5: MONITOREO EN TIEMPO REAL"

print_info "Monitoreando durante 4 minutos (el stress test dura 240 segundos)..."
echo ""

for i in {1..8}; do
    echo -e "${BLUE}=== Monitoreo $i/8 (cada 30s) ===${NC}"
    date
    echo ""

    echo "HPA Status:"
    kubectl get hpa -n $NAMESPACE 2>/dev/null || echo "No disponible"
    echo ""

    echo "Stress Pods:"
    kubectl get pods -n $NAMESPACE -l app=cpu-stress --no-headers 2>/dev/null | wc -l | xargs -I {} echo "Pods de stress test: {}"
    echo ""

    echo "CPU de Nodos:"
    kubectl top nodes 2>/dev/null || echo "Métricas no disponibles"
    echo ""

    echo "CPU de Stress Pods:"
    kubectl top pods -n $NAMESPACE -l app=cpu-stress 2>/dev/null | head -5 || echo "Métricas cargando..."
    echo ""

    echo -e "${BLUE}========================================${NC}"
    echo ""

    if [ $i -lt 8 ]; then
        sleep 30
    fi
done

# ============================================================================
# PASO 6: VERIFICAR RESULTADOS
# ============================================================================

print_header "PASO 6: VERIFICAR RESULTADOS"

print_info "Stress test completado. Verificando estado final..."
echo ""

echo "Jobs completados:"
kubectl get jobs -n $NAMESPACE
echo ""

echo "HPA Status:"
kubectl get hpa -n $NAMESPACE
echo ""

echo "Pods de php-apache:"
kubectl get pods -n $NAMESPACE -l app=php-apache
echo ""

echo "CPU de Nodos (post-test):"
kubectl top nodes
echo ""

print_info "Verificando eventos de escalamiento del HPA..."
kubectl describe hpa php-apache -n $NAMESPACE | grep -A 10 "Events:" || echo "No hay eventos recientes"
echo ""

# ============================================================================
# PASO 7: CLOUDWATCH
# ============================================================================

print_header "PASO 7: VERIFICAR MÉTRICAS EN CLOUDWATCH"

print_warning "AHORA verifica CloudWatch Dashboard:"
echo "https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
echo ""

print_info "Deberías ver:"
echo "  ✓ Pico de CPU en el widget 'EKS Nodes - CPU Utilization'"
echo "  ✓ Incremento de ~1% a ~40-45% durante el test"
echo "  ✓ Regreso a baseline (~1-2%) después del test"
echo ""

print_warning "Si no ves datos:"
echo "  1. Ajusta el rango de tiempo a 'Last 15 minutes'"
echo "  2. Click en refresh (⟳)"
echo "  3. Espera 5 minutos (CloudWatch tiene delay)"
echo ""

print_info "Verificando métricas desde CLI..."
INSTANCE_ID="i-0445d8edf1ffb4fb4"  # ip-10-0-0-37
START_TIME=$(date -u -d '15 minutes ago' '+%Y-%m-%dT%H:%M:%S')
END_TIME=$(date -u '+%Y-%m-%dT%H:%M:%S')

echo "Consultando CloudWatch para nodo $INSTANCE_ID..."
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=$INSTANCE_ID \
  --start-time $START_TIME \
  --end-time $END_TIME \
  --period 60 \
  --statistics Maximum \
  --region $REGION \
  --output table \
  2>/dev/null || print_warning "Error al consultar CloudWatch (puede ser normal si hay delay)"

echo ""

wait_for_input

# ============================================================================
# PASO 8: LIMPIEZA (OPCIONAL)
# ============================================================================

print_header "PASO 8: LIMPIEZA (OPCIONAL)"

echo -e "${YELLOW}¿Quieres limpiar los recursos de la demo?${NC}"
echo "  1) Limpiar solo jobs completados (RECOMENDADO)"
echo "  2) Limpiar todo (incluyendo php-apache y HPA)"
echo "  3) No limpiar (mantener todo)"
echo ""
read -p "Opción (1/2/3): " CLEANUP_OPTION

case $CLEANUP_OPTION in
    1)
        print_info "Limpiando jobs completados..."
        kubectl delete job cpu-stress -n $NAMESPACE 2>/dev/null || echo "No job cpu-stress"
        kubectl delete job load-generator -n $NAMESPACE 2>/dev/null || echo "No job load-generator"
        print_info "Jobs eliminados"
        ;;
    2)
        print_warning "Eliminando TODOS los recursos de la demo..."
        kubectl delete -f k8s/hpa-demo-complete.yaml
        kubectl delete -f k8s/stress-test-aggressive.yaml 2>/dev/null || true
        print_info "Recursos eliminados"
        ;;
    3)
        print_info "Recursos mantenidos"
        ;;
    *)
        print_warning "Opción no válida. No se limpió nada."
        ;;
esac

# ============================================================================
# RESUMEN FINAL
# ============================================================================

print_header "DEMO COMPLETADA"

echo -e "${GREEN}✓ Cluster verificado${NC}"
echo -e "${GREEN}✓ Aplicación desplegada${NC}"
echo -e "${GREEN}✓ HPA configurado${NC}"
echo -e "${GREEN}✓ Stress test ejecutado${NC}"
echo -e "${GREEN}✓ Métricas monitoreadas${NC}"
echo ""

print_info "Recursos creados:"
echo "  - Namespace: $NAMESPACE"
echo "  - Deployment: php-apache"
echo "  - Service: php-apache"
echo "  - HPA: php-apache (Min: 1, Max: 5)"
echo ""

print_info "Dashboard de CloudWatch:"
echo "  https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard"
echo ""

print_info "Comandos útiles para continuar:"
echo "  # Ver HPA en tiempo real"
echo "  watch -n 2 kubectl get hpa -n $NAMESPACE"
echo ""
echo "  # Ver pods"
echo "  kubectl get pods -n $NAMESPACE -l app=php-apache"
echo ""
echo "  # Ejecutar otro stress test"
echo "  kubectl apply -f k8s/stress-test-aggressive.yaml"
echo ""
echo "  # Ver métricas de CPU"
echo "  kubectl top nodes"
echo ""

print_info "Para más detalles, revisa:"
echo "  - GUIA_COMPLETA_DEMO.md"
echo "  - VER_INCREMENTO_PODS.md"
echo "  - CLOUDWATCH_SETUP.md"
echo ""

echo -e "${GREEN}¡Demo completada exitosamente!${NC} 🚀"
echo ""
