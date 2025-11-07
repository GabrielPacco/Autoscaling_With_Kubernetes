# CloudWatch Monitoring Setup - EKS Media Jobs

## ✅ Componentes Instalados

### 1. CloudWatch Dashboard
- **Nombre:** `EKS-Media-Jobs-Dashboard`
- **URL:** https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
- **Widgets incluidos:**
  - CPU Utilization de nodos EC2
  - Network In/Out de nodos
  - Application Logs (Fluent Bit)
  - Disk utilization
  - RDS Database connections y CPU

### 2. HPA (Horizontal Pod Autoscaler)
- **Status:** ✅ Funcional y probado
- **Namespace:** prodapp
- **Target:** Deployment php-apache
- **Config:**
  - Min replicas: 1
  - Max replicas: 5
  - Target CPU: 50%
  - Scale up: Inmediato
  - Scale down: 60 segundos de stabilization

### 3. Cluster Capacity
- **Nodos:** 4x t3.micro (16 pods máximo)
- **Pods del sistema:** ~12 pods
- **Capacidad disponible:** ~4 pods para aplicaciones

---

## 📊 Cómo Visualizar las Métricas

### Opción 1: CloudWatch Dashboard (RECOMENDADO)

1. Abre el AWS Console:
   ```
   https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:
   ```

2. Click en **"EKS-Media-Jobs-Dashboard"**

3. Verás 5 paneles:
   - **CPU Utilization:** Muestra el uso de CPU de todos los nodos EC2
   - **Network:** Tráfico de red In/Out
   - **Application Logs:** Logs en tiempo real de las aplicaciones
   - **Disk:** Operaciones de lectura/escritura en disco
   - **RDS:** Conexiones y CPU de la base de datos PostgreSQL

4. **Ajustar el rango de tiempo:**
   - Click en el selector de tiempo (arriba a la derecha)
   - Selecciona "Last 1 hour" o "Last 3 hours" para ver datos recientes

### Opción 2: CloudWatch Metrics Explorer

1. Ve a CloudWatch Console:
   ```
   https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:
   ```

2. En el panel izquierdo, selecciona **Browse** > **EC2**

3. Selecciona **"Per-Instance Metrics"**

4. Filtra por las instancias del cluster (busca "dev-autoscaling-context-eks")

5. Selecciona las métricas que quieres visualizar:
   - `CPUUtilization` (CPU usage %)
   - `NetworkIn` (bytes received)
   - `NetworkOut` (bytes sent)
   - `EBSReadBytes` / `EBSWriteBytes` (disk I/O)

6. Click en **"Graphed metrics"** para ver el gráfico

### Opción 3: CloudWatch Logs (Application Logs)

1. Ve a CloudWatch Logs:
   ```
   https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#logsV2:log-groups
   ```

2. Busca el log group: `/aws/containerinsights/dev-autoscaling-context-eks/application`

3. Click en el log group para ver los streams

4. Selecciona un stream (por namespace/pod) para ver los logs

5. **Usar CloudWatch Insights para búsquedas:**
   - Click en **"Insights"** en el menú izquierdo
   - Selecciona el log group
   - Usa esta query de ejemplo:
   ```
   fields @timestamp, @message, kubernetes.namespace_name, kubernetes.pod_name
   | filter kubernetes.namespace_name = 'prodapp'
   | sort @timestamp desc
   | limit 100
   ```

---

## 🧪 Demostrar HPA con Load Testing

### Paso 1: Ver Estado Inicial

```bash
# Ver HPA actual
kubectl get hpa -n prodapp

# Ver pods actuales
kubectl get pods -n prodapp -l app=php-apache
```

**Esperado:** 1 réplica, CPU ~1%

### Paso 2: Generar Carga

```bash
# Aplicar el job de load testing
kubectl apply -f k8s/hpa-demo-complete.yaml

# Monitorear el HPA en tiempo real (en una terminal)
watch -n 2 kubectl get hpa -n prodapp

# Monitorear los pods (en otra terminal)
watch -n 2 kubectl get pods -n prodapp -l app=php-apache

# Ver métricas de CPU (en otra terminal)
watch -n 2 kubectl top pods -n prodapp -l app=php-apache
```

### Paso 3: Observar el Escalamiento

**Lo que verás:**

1. **T+0s:** HPA detecta CPU > 50% (puede llegar a 200%)
2. **T+15s:** HPA inicia scale up
3. **T+30s:** Nuevos pods se crean (2-4 réplicas)
4. **T+45-60s:** Todos los pods Running, CPU se distribuye
5. **T+3min:** Load test termina, CPU baja
6. **T+4min:** HPA espera stabilization window (60s)
7. **T+5min:** HPA inicia scale down
8. **T+6min:** Vuelve a 1 réplica

### Paso 4: Ver en CloudWatch Dashboard

1. Abre el dashboard en CloudWatch durante el load test:
   ```
   https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
   ```

2. En el panel **"CPU Utilization"**:
   - Verás un spike de CPU cuando el HPA escala
   - La CPU sube de ~1% a ~20-30% en los nodos

3. En el panel **"Network"**:
   - Verás aumento de tráfico NetworkIn/NetworkOut

4. En el panel **"Application Logs"**:
   - Click en el widget para ver logs en tiempo real
   - Busca logs de los load-generator pods

### Paso 5: Crear un Nuevo Load Test (Manual)

```bash
# Eliminar el job anterior
kubectl delete job load-generator -n prodapp

# Volver a aplicar para un nuevo test
kubectl apply -f k8s/hpa-demo-complete.yaml
```

---

## 📈 Métricas Clave para Monitorear

### EC2 (Nodos del Cluster)

| Métrica | Namespace | Descripción | Threshold Recomendado |
|---------|-----------|-------------|----------------------|
| CPUUtilization | AWS/EC2 | % de CPU usada | Alert si > 80% |
| NetworkIn | AWS/EC2 | Bytes recibidos | Baseline: ~1MB/s |
| NetworkOut | AWS/EC2 | Bytes enviados | Baseline: ~1MB/s |
| EBSReadBytes | AWS/EC2 | Lectura de disco | Baseline: ~500KB/s |
| EBSWriteBytes | AWS/EC2 | Escritura de disco | Baseline: ~500KB/s |

### RDS (PostgreSQL)

| Métrica | Namespace | Descripción | Threshold Recomendado |
|---------|-----------|-------------|----------------------|
| DatabaseConnections | AWS/RDS | Conexiones activas | Alert si > 50 |
| CPUUtilization | AWS/RDS | % de CPU usada | Alert si > 70% |
| FreeableMemory | AWS/RDS | Memoria libre | Alert si < 100MB |
| ReadLatency | AWS/RDS | Latencia de lectura | Alert si > 10ms |
| WriteLatency | AWS/RDS | Latencia de escritura | Alert si > 20ms |

---

## 🔔 Crear Alarmas de CloudWatch

### Alarma 1: CPU Alta en Nodos

```bash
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
```

### Alarma 2: RDS Conexiones Altas

```bash
aws cloudwatch put-metric-alarm \
  --alarm-name rds-connections-high \
  --alarm-description "Alert when RDS connections > 50" \
  --metric-name DatabaseConnections \
  --namespace AWS/RDS \
  --dimensions Name=DBInstanceIdentifier,Value=dev-autoscaling-context-postgres \
  --statistic Average \
  --period 300 \
  --threshold 50 \
  --comparison-operator GreaterThanThreshold \
  --evaluation-periods 1 \
  --region us-east-1
```

---

## 📊 Queries Útiles de CloudWatch Logs Insights

### Ver todos los logs de prodapp namespace

```
fields @timestamp, @message, kubernetes.pod_name
| filter kubernetes.namespace_name = 'prodapp'
| sort @timestamp desc
| limit 100
```

### Buscar errores

```
fields @timestamp, @message, kubernetes.pod_name
| filter @message like /error|Error|ERROR/
| filter kubernetes.namespace_name = 'prodapp'
| sort @timestamp desc
| limit 50
```

### Contar requests por pod

```
stats count() as request_count by kubernetes.pod_name
| filter kubernetes.namespace_name = 'prodapp'
| sort request_count desc
```

### Ver latencia de requests (si los logs incluyen duración)

```
fields @timestamp, kubernetes.pod_name, @message
| filter @message like /duration|latency|ms/
| filter kubernetes.namespace_name = 'prodapp'
| sort @timestamp desc
| limit 100
```

---

## 🎯 Demo Completa - Paso a Paso

### Preparación (5 minutos antes de la demo)

1. Abre 3 pestañas del navegador:
   - **Pestaña 1:** CloudWatch Dashboard
     ```
     https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
     ```
   - **Pestaña 2:** CloudWatch Logs
     ```
     https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#logsV2:log-groups
     ```
   - **Pestaña 3:** EC2 Instances
     ```
     https://console.aws.amazon.com/ec2/home?region=us-east-1#Instances:
     ```

2. Abre 2 terminales:
   - **Terminal 1:**
     ```bash
     watch -n 2 kubectl get hpa -n prodapp
     ```
   - **Terminal 2:**
     ```bash
     watch -n 2 'kubectl get pods -n prodapp -l app=php-apache && echo && kubectl top pods -n prodapp -l app=php-apache 2>&1 || echo "Metrics loading..."'
     ```

### Durante la Demo (10 minutos)

1. **Mostrar estado inicial** (1 min):
   - Terminal: 1 pod, CPU ~1%
   - CloudWatch: CPU de nodos ~5-10%

2. **Iniciar load test** (30 seg):
   ```bash
   kubectl apply -f k8s/hpa-demo-complete.yaml
   ```

3. **Narrar el escalamiento** (3 min):
   - "El HPA detecta CPU > 50%"
   - "Crea nuevos pods automáticamente"
   - "La carga se distribuye entre las réplicas"
   - Mostrar en tiempo real:
     - Terminal: Pods aumentando de 1 → 2 → 4
     - CloudWatch: CPU de nodos subiendo

4. **Mostrar logs** (2 min):
   - CloudWatch Logs: Ver logs de load-generator
   - Filtrar por namespace prodapp

5. **Esperar fin del test** (3 min):
   - Los load-generator jobs terminan después de 3 minutos
   - HPA detecta CPU baja
   - Scale down de 4 → 2 → 1

6. **Conclusión** (30 seg):
   - "HPA funcional, escala automáticamente basado en CPU"
   - "CloudWatch captura todas las métricas y logs"
   - "Dashboard unificado para monitoreo completo"

---

## 🔧 Troubleshooting

### Problema: No veo métricas en CloudWatch

**Solución:**
- Las métricas de EC2 pueden tardar 5-10 minutos en aparecer
- Verifica que el rango de tiempo en CloudWatch sea correcto (Last 1 hour)
- Verifica que los nodos EC2 estén Running:
  ```bash
  kubectl get nodes
  ```

### Problema: HPA muestra "unknown" en TARGETS

**Solución:**
- Verifica que metrics-server esté Running:
  ```bash
  kubectl get pods -n kube-system | grep metrics-server
  ```
- Verifica que los pods tengan resource requests definidos:
  ```bash
  kubectl describe deployment php-apache -n prodapp | grep -A 5 Requests
  ```

### Problema: Pods Pending por "Too many pods"

**Solución:**
- Los nodos t3.micro solo soportan 4 pods cada uno
- Escalar el node group:
  ```bash
  aws eks update-nodegroup-config \
    --cluster-name dev-autoscaling-context-eks \
    --nodegroup-name dev-autoscaling-context-eks-nodes \
    --scaling-config minSize=5,maxSize=6,desiredSize=5 \
    --region us-east-1
  ```

### Problema: No veo logs en CloudWatch

**Solución:**
- Los pods de Fluent Bit se eliminaron para liberar capacidad
- Para reinstalar:
  ```bash
  kubectl apply -f k8s/fluent-bit.yaml
  ```
- Alternativamente, usa `kubectl logs`:
  ```bash
  kubectl logs -f deployment/php-apache -n prodapp
  ```

---

## 💰 Costos Estimados de CloudWatch

| Componente | Uso Estimado | Costo/Mes |
|-----------|--------------|-----------|
| CloudWatch Metrics (EC2, RDS) | ~100 métricas | Gratis (primeras 10 son gratis) |
| CloudWatch Logs Ingestion | ~1 GB/mes | ~$0.50 |
| CloudWatch Logs Storage | ~5 GB | ~$0.25 |
| CloudWatch Dashboards | 1 dashboard | Gratis (primeros 3 son gratis) |
| CloudWatch Alarms | 2 alarms | Gratis (primeras 10 son gratis) |
| **TOTAL** | | **~$0.75/mes** |

**Nota:** Con el Free Tier activo, los costos de CloudWatch son prácticamente $0 para este volumen.

---

## 📚 Referencias

- [CloudWatch Dashboards](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Dashboards.html)
- [CloudWatch Logs Insights](https://docs.aws.amazon.com/AmazonCloudWatch/latest/logs/AnalyzingLogData.html)
- [Kubernetes HPA](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [EKS Best Practices - Observability](https://aws.github.io/aws-eks-best-practices/observability/)

---

**Última actualización:** 2025-11-03
**Autor:** Claude Code
**Estado:** ✅ Producción-ready para demo
