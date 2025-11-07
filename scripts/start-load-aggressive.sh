#!/bin/bash
# Script AGRESIVO para generar carga máxima (sin errores de Git Bash)

NAMESPACE="prodapp"
APP_URL="http://php-apache.${NAMESPACE}.svc.cluster.local"

echo "MODO AGRESIVO: Creando 5 generadores de carga intensiva..."
echo ""

# Crear 5 pods usando kubectl apply con YAML inline
for i in 1 2 3 4 5; do
    echo "Creando generador $i/5..."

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
echo "OK - 5 generadores de carga MAXIMA iniciados"
echo ""
echo "Esperando 10 segundos para que los pods inicien..."
sleep 10

echo ""
echo "Estado de los generadores:"
kubectl get pods -n ${NAMESPACE} -l app=load-generator 2>&1 | grep -v "Asociaci"

echo ""
echo "CARGA ACTIVA - CPU subira rapidamente"
echo ""
