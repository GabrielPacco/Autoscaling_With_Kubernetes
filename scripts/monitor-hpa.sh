#!/bin/bash
# Script para monitorear el HPA continuamente

NAMESPACE="prodapp"
INTERVAL=5

echo "Monitoreando HPA cada ${INTERVAL} segundos..."
echo "Presiona Ctrl+C para detener"
echo ""

while true; do
    clear
    echo "=== $(date) ==="
    echo ""
    echo "HPA Status:"
    kubectl get hpa -n $NAMESPACE 2>&1 | grep -v "Asociaci"
    echo ""
    echo "Pods:"
    kubectl get pods -n $NAMESPACE 2>&1 | grep php | grep -v "Asociaci"
    echo ""
    echo "Resource Usage:"
    kubectl top pods -n $NAMESPACE 2>/dev/null | grep php || echo "Esperando métricas..."

    sleep $INTERVAL
done
