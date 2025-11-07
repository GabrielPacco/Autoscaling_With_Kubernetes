#!/bin/bash

# Script para probar autoescalado de Kubernetes con CARGA AGRESIVA
# Uso: ./test-autoscaling-aggressive.sh

NAMESPACE="prodapp"
APP_NAME="php-apache"
APP_URL="http://${APP_NAME}.${NAMESPACE}.svc.cluster.local"
NUM_GENERATORS=5

# Colores para output
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
RED='\033[0;31m'
BLUE='\033[0;34m'
NC='\033[0m' # No Color

echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}   TEST DE AUTOESCALADO KUBERNETES${NC}"
echo -e "${RED}         MODO AGRESIVO${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""

# Función para mostrar estado
show_status() {
    echo -e "${YELLOW}--- Estado Actual ---${NC}"
    kubectl get hpa -n $NAMESPACE 2>&1 | grep -v "Asociaci"
    echo ""
    kubectl get pods -n $NAMESPACE 2>&1 | grep $APP_NAME | grep -v "Asociaci"
    echo ""
    kubectl top pods -n $NAMESPACE 2>/dev/null | grep $APP_NAME || echo "Esperando métricas..."
    echo ""
}

# Paso 1: Verificar estado inicial
echo -e "${GREEN}[1/5] Verificando estado inicial...${NC}"
show_status
sleep 2

# Paso 2: Iniciar múltiples generadores de carga (AGRESIVO)
echo -e "${GREEN}[2/5] Iniciando ${NUM_GENERATORS} generadores de carga intensiva...${NC}"
echo -e "${RED}MODO AGRESIVO: Generando carga maxima${NC}"
echo ""

# Crear 5 pods de carga simultáneos usando YAML
for i in $(seq 1 $NUM_GENERATORS); do
    echo -e "${YELLOW}Creando generador $i/${NUM_GENERATORS}...${NC}"

    kubectl apply -f - <<EOF 2>&1 | grep -v "Asociaci"
apiVersion: v1
kind: Pod
metadata:
  name: load-gen-$i
  namespace: ${NAMESPACE}
  labels:
    app: load-generator
spec:
  containers:
  - name: load-gen
    image: busybox:1.28
    command: ["/bin/sh"]
    args: ["-c", "while true; do wget -q -O- ${APP_URL}; done"]
  restartPolicy: Never
EOF

    sleep 0.2
done

echo ""
echo -e "${GREEN}OK - ${NUM_GENERATORS} generadores de carga iniciados${NC}"
echo ""
echo -e "${YELLOW}Esperando 10 segundos para que los pods inicien...${NC}"
sleep 10

# Paso 3: Monitorear escalado ascendente (2 minutos)
echo ""
echo -e "${GREEN}[3/5] Monitoreando escalado ascendente (2 minutos)...${NC}"
echo -e "${YELLOW}Esperando que el HPA detecte la carga y escale...${NC}"
echo ""

for i in {1..6}; do
    echo -e "${BLUE}=== Check $i/6 (cada 20s) ===${NC}"
    date
    show_status
    sleep 20
done

# Paso 4: Detener todos los generadores de carga
echo -e "${GREEN}[4/5] Deteniendo todos los generadores de carga...${NC}"
kubectl delete pods -n $NAMESPACE -l app=load-generator 2>&1 | grep -v "Asociaci"
echo -e "${GREEN}OK - Todos los generadores de carga detenidos${NC}"
echo ""

# Paso 5: Monitorear escalado descendente (2 minutos)
echo -e "${GREEN}[5/5] Monitoreando escalado descendente (2 minutos)...${NC}"
echo -e "${YELLOW}Esperando que el HPA reduzca las réplicas...${NC}"
echo ""

for i in {1..6}; do
    echo -e "${BLUE}=== Check $i/6 (cada 20s) ===${NC}"
    date
    show_status
    sleep 20
done

# Resumen final
echo -e "${BLUE}========================================${NC}"
echo -e "${BLUE}         PRUEBA COMPLETADA${NC}"
echo -e "${BLUE}========================================${NC}"
echo ""
echo -e "${GREEN}Estado Final:${NC}"
show_status

echo -e "${YELLOW}Eventos del HPA:${NC}"
kubectl describe hpa $APP_NAME -n $NAMESPACE 2>&1 | grep -A 15 "Events:" | grep -v "Asociaci"

echo ""
