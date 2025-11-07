# 📊 Guía Visual: Cómo Ver Métricas en CloudWatch

## ✅ CONFIRMADO: Las métricas SÍ están fluyendo a CloudWatch

Acabo de verificar y las métricas de CPU están disponibles en CloudWatch.

---

## 🎯 Paso a Paso para Ver las Métricas

### Opción 1: Dashboard (MÁS FÁCIL) ⭐ RECOMENDADO

1. **Abre este link en tu navegador:**
   ```
   https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
   ```

2. **IMPORTANTE: Ajusta el rango de tiempo**
   - En la esquina superior derecha, verás un selector de tiempo
   - Click en el selector (dice "1h", "3h", o "custom")
   - Selecciona **"Last 15 minutes"** o **"Last 1 hour"**
   - Click en **"Apply"**

3. **Refresca el dashboard**
   - Click en el botón de refresh (⟳) en la esquina superior derecha
   - O presiona F5 en tu teclado

4. **Lo que verás:**
   - **Widget "EKS Nodes - CPU Utilization (Real-time)":**
     - 4 líneas de colores (una por cada nodo)
     - Durante el load test, verás un pequeño aumento de CPU (~2-5%)
     - La línea del nodo que ejecuta php-apache subirá más

   - **Widget "EKS Nodes - Network Traffic":**
     - Verás aumento en NetworkIn/NetworkOut durante la carga

---

### Opción 2: CloudWatch Metrics Explorer (MÁS DETALLADO)

1. **Abre CloudWatch Metrics:**
   ```
   https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:
   ```

2. **En el panel izquierdo, click en "All metrics"**

3. **Click en "EC2"**

4. **Click en "Per-Instance Metrics"**

5. **Busca las métricas de CPU:**
   - En la caja de búsqueda, escribe: `CPUUtilization`
   - Verás una lista de instancias (i-01ed17c9c3cfca72f, etc.)

6. **Selecciona las 4 instancias:**
   - Check las 4 checkboxes al lado de cada instancia
   - Esto agregará las métricas al gráfico

7. **Ajusta el rango de tiempo:**
   - Arriba del gráfico, click en el selector de tiempo
   - Selecciona **"1h"** (última hora)

8. **Personaliza el gráfico:**
   - Click en la pestaña **"Graphed metrics"**
   - Puedes cambiar:
     - **Statistic:** Average, Sum, Maximum, etc.
     - **Period:** 1 minute, 5 minutes, etc.
     - **Label:** Renombra las líneas para identificarlas mejor

---

### Opción 3: Métricas en Tiempo Real (CLI)

Si prefieres ver desde la terminal, usa este comando:

```bash
# Ver CPU de un nodo específico (últimos 10 minutos)
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=i-01ed17c9c3cfca72f \
  --start-time $(date -u -d '10 minutes ago' '+%Y-%m-%dT%H:%M:%S') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') \
  --period 60 \
  --statistics Average \
  --region us-east-1 \
  --query 'Datapoints[*].[Timestamp,Average]' \
  --output table
```

**Para todas las instancias:**
```bash
# Node 1
aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value=i-01ed17c9c3cfca72f --start-time $(date -u -d '10 minutes ago' '+%Y-%m-%dT%H:%M:%S') --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') --period 60 --statistics Average --region us-east-1 --output table

# Node 2
aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value=i-0445d8edf1ffb4fb4 --start-time $(date -u -d '10 minutes ago' '+%Y-%m-%dT%H:%M:%S') --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') --period 60 --statistics Average --region us-east-1 --output table

# Node 3
aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value=i-00b674dbf11df4fdf --start-time $(date -u -d '10 minutes ago' '+%Y-%m-%dT%H:%M:%S') --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') --period 60 --statistics Average --region us-east-1 --output table

# Node 4
aws cloudwatch get-metric-statistics --namespace AWS/EC2 --metric-name CPUUtilization --dimensions Name=InstanceId,Value=i-0513823709b00a99b --start-time $(date -u -d '10 minutes ago' '+%Y-%m-%dT%H:%M:%S') --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') --period 60 --statistics Average --region us-east-1 --output table
```

---

## 🔍 Por Qué No Ves Cambios Dramáticos en CloudWatch

### Razón 1: Los nodos t3.micro son muy pequeños
- **CPU total por nodo:** 2 vCPUs (100% = 2000m en Kubernetes)
- **CPU del pod php-apache:** 200m (10% de un core)
- **Impacto en el nodo:** ~2-5% de CPU total

### Razón 2: CloudWatch agrega datos cada 1-5 minutos
- Las métricas de EC2 se reportan cada **1 minuto** (detailed monitoring) o **5 minutos** (basic monitoring)
- Los spikes cortos de CPU pueden no ser visibles si duran menos de 1 minuto

### Razón 3: La carga está distribuida
- Tenemos 4 nodos
- Los pods se distribuyen entre ellos
- El impacto en cada nodo individual es pequeño

---

## 💡 Cómo Ver un Cambio MÁS Visible en CloudWatch

### Opción A: Aumentar la carga (más load generators)

Edita el archivo `k8s/hpa-demo-complete.yaml`:

```yaml
spec:
  parallelism: 10  # Aumenta de 3 a 10
  completions: 10  # Aumenta de 3 a 10
```

Luego ejecuta:
```bash
kubectl delete job load-generator -n prodapp
kubectl apply -f k8s/hpa-demo-complete.yaml
```

Esto creará **10 pods generadores de carga** en lugar de 3, lo que aumentará significativamente el uso de CPU.

### Opción B: Usar stress test más agresivo

Crea un nuevo job con CPU-intensive workload:

```yaml
apiVersion: batch/v1
kind: Job
metadata:
  name: cpu-stress
  namespace: prodapp
spec:
  parallelism: 5
  completions: 5
  template:
    spec:
      restartPolicy: Never
      containers:
      - name: stress
        image: polinux/stress
        command:
        - stress
        - --cpu
        - "2"
        - --timeout
        - "300s"
        resources:
          requests:
            cpu: 500m
            memory: 128Mi
          limits:
            cpu: 1000m
            memory: 256Mi
```

Guárdalo como `k8s/stress-test.yaml` y ejecuta:
```bash
kubectl apply -f k8s/stress-test.yaml
```

Esto generará **mucha más carga de CPU** y será más visible en CloudWatch.

---

## 📸 Qué Buscar en CloudWatch Durante el Load Test

### Antes del Load Test (Baseline)
- **CPU:** ~1-2% por nodo
- **NetworkIn/Out:** ~100-500 KB/s
- **HPA Replicas:** 1 pod

### Durante el Load Test (Pico)
- **CPU:** ~5-15% por nodo (con load test actual)
- **CPU:** ~30-50% por nodo (con stress test agresivo)
- **NetworkIn/Out:** ~1-5 MB/s
- **HPA Replicas:** 3-5 pods

### Después del Load Test (Cool down)
- **CPU:** Vuelve a ~1-2%
- **NetworkIn/Out:** Vuelve a baseline
- **HPA Replicas:** Baja a 1 pod (después de 60s de stabilization)

---

## 🎬 Timeline Completo del Load Test

| Tiempo | kubectl (HPA) | CloudWatch (CPU %) | Qué está pasando |
|--------|---------------|-------------------|------------------|
| T+0s | 1 replica, CPU 1% | Node CPU: 1-2% | Estado inicial |
| T+10s | 1 replica, CPU 200% | Node CPU: 2-3% | Load test inicia, pod saturado |
| T+30s | HPA detecta, inicia scale up | Node CPU: 2-3% | HPA crea nuevos pods |
| T+60s | 3-4 replicas, CPU 50-100% | Node CPU: 5-10% | Múltiples pods corriendo |
| T+3min | Load test termina | Node CPU: 5-10% (pico) | Carga máxima alcanzada |
| T+4min | CPU baja a 1-5% | Node CPU: 3-5% | Pods idle |
| T+5min | HPA inicia scale down | Node CPU: 2-3% | Estabilización |
| T+6min | 1 replica | Node CPU: 1-2% | Vuelve a baseline |

---

## 🔗 Links Directos (copia y pega en el navegador)

### Dashboard Principal
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
```

### Métrica Específica: CPU del Nodo 1
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:graph=~(metrics~(~(~'AWS*2fEC2~'CPUUtilization~'InstanceId~'i-01ed17c9c3cfca72f))~region~'us-east-1);query=~'*7bAWS*2fEC2*2cInstanceId*7d
```

### Todas las Métricas de EC2
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:graph=~();namespace=AWS/EC2
```

---

## ⚡ Comando Rápido para Ver Métricas Ahora Mismo

```bash
# Ejecuta esto para ver las métricas de los últimos 15 minutos
aws cloudwatch get-metric-statistics \
  --namespace AWS/EC2 \
  --metric-name CPUUtilization \
  --dimensions Name=InstanceId,Value=i-01ed17c9c3cfca72f \
  --start-time $(date -u -d '15 minutes ago' '+%Y-%m-%dT%H:%M:%S') \
  --end-time $(date -u '+%Y-%m-%dT%H:%M:%S') \
  --period 60 \
  --statistics Average,Maximum \
  --region us-east-1 \
  --output table
```

---

## 🎯 Resumen

**¿Por qué no ves métricas dramáticas?**
- Los nodos t3.micro son pequeños (2 vCPU)
- El pod php-apache solo usa 200m CPU (10% de 1 core)
- La carga se distribuye entre 4 nodos
- Resultado: Solo ves ~2-5% de aumento en CPU por nodo

**Solución:**
1. Usa el **Dashboard de CloudWatch** con rango "Last 15 minutes"
2. Busca cambios sutiles de ~1% → ~5% en CPU
3. Para cambios más dramáticos, usa el **stress test agresivo** (Opción B arriba)

**Lo importante:**
- ✅ CloudWatch **SÍ está recibiendo métricas**
- ✅ El HPA **SÍ está funcionando** (escaló de 1 → 4 pods)
- ✅ Las métricas **SÍ son visibles** en CloudWatch (solo son sutiles)

---

**Última actualización:** 2025-11-03 22:55 UTC
**Estado actual:** Load test completado, HPA funcionando, métricas disponibles en CloudWatch
