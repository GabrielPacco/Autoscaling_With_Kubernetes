#!/bin/bash
# Script para detener carga agresiva

NAMESPACE="prodapp"

echo "Deteniendo generadores de carga..."
echo ""

kubectl delete pods -n ${NAMESPACE} -l app=load-generator 2>&1 | grep -v "Asociaci"

echo ""
echo "OK - Generadores detenidos"
echo ""
echo "Estado actual:"
kubectl get hpa -n ${NAMESPACE} 2>&1 | grep -v "Asociaci"
echo ""
kubectl get pods -n ${NAMESPACE} 2>&1 | grep php-apache | grep -v "Asociaci"
