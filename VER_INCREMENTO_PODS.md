# 📊 Cómo Ver el Incremento de Pods en Kubernetes

Esta guía te muestra **exactamente dónde y cómo** ver el escalamiento automático de pods (instancias) en tu cluster EKS.

---

## 🎯 ¿Qué es el "Incremento de Pods"?

Cuando hablamos de **"incremento de pods"**, nos referimos a:
- 📈 **Horizontal Pod Autoscaler (HPA)** creando más réplicas del pod `php-apache`
- 🔄 Pasar de **1 pod** → **2, 3, 4, o 5 pods** basado en la carga de CPU
- 📦 Cada pod = una instancia de tu aplicación corriendo en el cluster

**Nota:** En Kubernetes, los pods SON las instancias de tu aplicación. No escalamos los nodos (servidores), escalamos los pods (containers).

---

## 1. Ver Pods desde la Terminal

### Opción A: Comando Simple

```bash
# Ver pods de la aplicación (snapshot)
kubectl get pods -n prodapp
```

**Salida típica:**
```
NAME                          READY   STATUS    RESTARTS   AGE
php-apache-5599fdf996-xxxxx   1/1     Running   0          5m
```

**Explicación de columnas:**
- `NAME`: Nombre único del pod
- `READY`: Containers listos / Containers totales
- `STATUS`: Estado actual (Running, Pending, Completed, etc.)
- `RESTARTS`: Cuántas veces se reinició
- `AGE`: Tiempo desde que se creó

### Opción B: Con Etiquetas (Solo php-apache)

```bash
# Filtrar SOLO los pods de php-apache
kubectl get pods -n prodapp -l app=php-apache
```

Esto excluye pods de load tests o stress tests.

### Opción C: Con Más Detalle

```bash
# Ver en qué nodo está cada pod
kubectl get pods -n prodapp -l app=php-apache -o wide
```

**Salida típica:**
```
NAME                          READY   STATUS    NODE
php-apache-5599fdf996-xxxxx   1/1     Running   ip-10-0-0-37.ec2.internal
php-apache-5599fdf996-yyyyy   1/1     Running   ip-10-0-128-225.ec2.internal
php-apache-5599fdf996-zzzzz   1/1     Running   ip-10-0-0-35.ec2.internal
```

**Esto muestra:** 3 pods distribuidos en 3 nodos diferentes.

### Opción D: Monitoreo en Tiempo Real (RECOMENDADO)

```bash
# Actualización automática cada 2 segundos
watch -n 2 kubectl get pods -n prodapp -l app=php-apache
```

**Esto te permite VER el escalamiento en vivo:**
- Antes: 1 pod
- Durante: 2, 3, 4 pods (se crean en tiempo real)
- Después: Vuelve a 1 pod

**Atajos:**
- `Ctrl+C` para salir del watch

---

## 2. Ver el HPA (Horizontal Pod Autoscaler)

El HPA es el componente que DECIDE cuántos pods crear.

### Ver HPA Status

```bash
kubectl get hpa -n prodapp
```

**Salida típica (ANTES del load test):**
```
NAME         REFERENCE               TARGETS   MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   1%/50%    1         5         1          10m
```

**Salida típica (DURANTE el load test - CPU ALTO):**
```
NAME         REFERENCE               TARGETS    MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   200%/50%   1         5         4          10m
```

**Salida típica (DESPUÉS del load test - SCALING DOWN):**
```
NAME         REFERENCE               TARGETS   MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   1%/50%    1         5         2          10m
```

**Explicación de TARGETS:**
```
TARGETS: 200%/50%
         ↑    ↑
         |    └─ Target (objetivo): 50% CPU
         └────── Actual: 200% CPU (¡el doble del objetivo!)
```

**Cuando TARGETS > 50%:** HPA crea MÁS pods
**Cuando TARGETS < 50%:** HPA elimina pods (después de 60s)

### Ver HPA en Tiempo Real

```bash
watch -n 2 kubectl get hpa -n prodapp
```

**Verás la columna REPLICAS cambiar:**
```
REPLICAS: 1 → 2 → 3 → 4 (escalando hacia arriba)
REPLICAS: 4 → 3 → 2 → 1 (escalando hacia abajo)
```

### Ver Detalles del HPA

```bash
kubectl describe hpa php-apache -n prodapp
```

**Busca la sección "Events" al final:**
```
Events:
  Type    Reason             Age   Message
  ----    ------             ----  -------
  Normal  SuccessfulRescale  5m    New size: 4; reason: cpu resource utilization above target
  Normal  SuccessfulRescale  2m    New size: 2; reason: cpu resource utilization below target
  Normal  SuccessfulRescale  1m    New size: 1; reason: All metrics below target
```

**Estos eventos muestran CUÁNDO y POR QUÉ escaló el HPA.**

---

## 3. Ver el Deployment (Controlador de Pods)

El Deployment es el que CREA los pods basándose en las instrucciones del HPA.

```bash
kubectl get deployment php-apache -n prodapp
```

**Salida típica:**
```
NAME         READY   UP-TO-DATE   AVAILABLE   AGE
php-apache   4/4     4            4           15m
```

**Explicación:**
- `READY`: 4/4 = 4 pods listos de 4 deseados
- `UP-TO-DATE`: Pods con la versión más reciente
- `AVAILABLE`: Pods disponibles para recibir tráfico

**Cuando escala:**
```
# Antes
READY: 1/1

# Durante escalamiento
READY: 2/4  ← Solo 2 están Ready, esperando 2 más

# Después
READY: 4/4  ← Todos listos
```

---

## 4. Ver el ReplicaSet (Histórico de Réplicas)

```bash
kubectl get replicaset -n prodapp
```

**Salida típica:**
```
NAME                    DESIRED   CURRENT   READY   AGE
php-apache-5599fdf996   4         4         4       15m
```

**Explicación:**
- `DESIRED`: Réplicas que DEBERÍAN existir (dictado por HPA)
- `CURRENT`: Réplicas que existen actualmente
- `READY`: Réplicas listas para recibir tráfico

---

## 5. Ver en la AWS Console (EKS UI)

### Opción A: EKS Console - Workloads View

1. **Ir a EKS Console:**
   ```
   https://console.aws.amazon.com/eks/home?region=us-east-1#/clusters/dev-autoscaling-context-eks
   ```

2. **Click en la pestaña "Resources"**

3. **Click en "Workloads"**

4. **Filtrar por namespace:**
   - En el dropdown, selecciona `prodapp`

5. **Verás:**
   - **Deployments:** `php-apache` (1 deployment)
   - **ReplicaSets:** Histórico de réplicas
   - **Pods:** Lista de TODOS los pods

6. **Click en "php-apache" deployment:**
   - Verás: Desired replicas, Current replicas, Available replicas
   - Scroll abajo: Lista de pods individuales

### Opción B: CloudWatch Container Insights (Requiere instalación)

**Nota:** Container Insights NO está instalado debido a limitaciones de capacidad.

Si estuviera instalado, verías:
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#container-insights:infrastructure
```

- Vista gráfica de pods por namespace
- CPU y memoria de cada pod
- Conteo de pods en tiempo real

---

## 6. Ver Métricas de CPU por Pod

```bash
# Ver CPU y memoria de cada pod
kubectl top pods -n prodapp -l app=php-apache
```

**Salida típica (ANTES del load test):**
```
NAME                          CPU(cores)   MEMORY(bytes)
php-apache-5599fdf996-xxxxx   1m           17Mi
```

**Salida típica (DURANTE el load test - 1 pod sobrecargado):**
```
NAME                          CPU(cores)   MEMORY(bytes)
php-apache-5599fdf996-xxxxx   200m         17Mi
```

**Salida típica (DURANTE el load test - 4 pods compartiendo carga):**
```
NAME                          CPU(cores)   MEMORY(bytes)
php-apache-5599fdf996-aaaaa   50m          15Mi
php-apache-5599fdf996-bbbbb   48m          14Mi
php-apache-5599fdf996-ccccc   52m          15Mi
php-apache-5599fdf996-ddddd   51m          14Mi
```

**Notarás:** La carga se DISTRIBUYE entre los pods.

---

## 7. Demo en Vivo - Ver el Escalamiento Paso a Paso

### Preparación: Abrir 4 Terminales

**Terminal 1: HPA**
```bash
watch -n 2 kubectl get hpa -n prodapp
```

**Terminal 2: Pods**
```bash
watch -n 2 kubectl get pods -n prodapp -l app=php-apache
```

**Terminal 3: CPU de Pods**
```bash
watch -n 2 kubectl top pods -n prodapp -l app=php-apache
```

**Terminal 4: Comandos (para ejecutar load test)**
```bash
# Mantén esta terminal libre para comandos
```

### Paso 1: Ver Estado Inicial

En **Terminal 4**, ejecuta:
```bash
echo "=== ESTADO INICIAL ==="
kubectl get hpa -n prodapp
kubectl get pods -n prodapp -l app=php-apache
kubectl top pods -n prodapp -l app=php-apache
```

**Verás:**
- HPA: 1 réplica, CPU 1%
- Pods: 1 pod Running
- Top: CPU ~1m (muy bajo)

### Paso 2: Iniciar Load Test

En **Terminal 4**, ejecuta:
```bash
kubectl apply -f k8s/hpa-demo-complete.yaml
```

### Paso 3: Observar en las Otras 3 Terminales

**Terminal 1 (HPA):**
```
T+0s:   TARGETS: 1%/50%    REPLICAS: 1
T+30s:  TARGETS: 200%/50%  REPLICAS: 1  ← CPU alto detectado
T+45s:  TARGETS: 180%/50%  REPLICAS: 3  ← HPA crea 2 pods más
T+60s:  TARGETS: 70%/50%   REPLICAS: 4  ← HPA crea 1 pod más
T+90s:  TARGETS: 50%/50%   REPLICAS: 4  ← Carga balanceada
T+180s: TARGETS: 1%/50%    REPLICAS: 4  ← Load test termina
T+240s: TARGETS: 1%/50%    REPLICAS: 2  ← HPA empieza a reducir
T+300s: TARGETS: 1%/50%    REPLICAS: 1  ← Vuelta a baseline
```

**Terminal 2 (Pods):**
```
T+0s:   1 pod Running
T+45s:  1 Running, 2 ContainerCreating  ← Nuevos pods iniciando
T+60s:  3 Running, 1 Pending             ← Esperando capacidad
T+75s:  4 Running                        ← Todos listos
T+240s: 2 Running, 2 Terminating         ← HPA reduciendo
T+300s: 1 Running                        ← Baseline restaurado
```

**Terminal 3 (CPU):**
```
T+0s:   1 pod: 1m CPU
T+30s:  1 pod: 200m CPU       ← ¡Sobrecargado!
T+75s:  4 pods: ~50m CPU cada uno  ← Carga distribuida
T+180s: 4 pods: ~1m CPU cada uno   ← Idle
```

### Paso 4: Ver Eventos

En **Terminal 4**, después del test:
```bash
kubectl describe hpa php-apache -n prodapp | grep -A 10 Events
```

**Verás:**
```
Events:
  Normal  SuccessfulRescale  5m   New size: 4; reason: cpu utilization above target
  Normal  SuccessfulRescale  2m   New size: 1; reason: All metrics below target
```

---

## 8. Comparación: Pods vs Nodos vs Cluster

### 🔹 POD (Container)
- **Qué es:** Una instancia de tu aplicación (php-apache)
- **Cuántos:** Empieza con 1, escala hasta 5 (HPA)
- **Cómo ver:** `kubectl get pods -n prodapp -l app=php-apache`
- **Ubicación:** Corre dentro de un nodo

### 🔹 NODO (EC2 Instance)
- **Qué es:** Un servidor (VM) que ejecuta pods
- **Cuántos:** 4 nodos t3.micro en este cluster
- **Cómo ver:** `kubectl get nodes`
- **Capacidad:** Cada nodo puede ejecutar ~4 pods (limitación t3.micro)

### 🔹 CLUSTER (EKS)
- **Qué es:** El conjunto completo de nodos administrado por EKS
- **Nombre:** `dev-autoscaling-context-eks`
- **Cómo ver:** `aws eks describe-cluster --name dev-autoscaling-context-eks --region us-east-1`

**Jerarquía:**
```
CLUSTER (dev-autoscaling-context-eks)
 └─ NODOS (4x t3.micro)
     ├─ Nodo 1 (ip-10-0-0-35)
     │   ├─ Pod: aws-node
     │   ├─ Pod: kube-proxy
     │   └─ Pod: coredns
     ├─ Nodo 2 (ip-10-0-0-37)
     │   ├─ Pod: aws-node
     │   ├─ Pod: kube-proxy
     │   ├─ Pod: metrics-server
     │   └─ Pod: php-apache-xxxxx ← TU APLICACIÓN
     ├─ Nodo 3 (ip-10-0-128-225)
     │   ├─ Pod: aws-node
     │   ├─ Pod: kube-proxy
     │   ├─ Pod: coredns
     │   └─ Pod: php-apache-yyyyy ← TU APLICACIÓN (cuando escala)
     └─ Nodo 4 (ip-10-0-128-30)
         ├─ Pod: aws-node
         ├─ Pod: kube-proxy
         └─ Pod: aws-load-balancer-controller
```

---

## 9. Ver en CloudWatch (Métricas de Nodos)

**Nota:** CloudWatch NO muestra pods individuales (solo nodos EC2), a menos que Container Insights esté instalado.

**Lo que SÍ puedes ver en CloudWatch:**
- ✅ CPU de los 4 nodos EC2
- ✅ Network traffic de los nodos
- ✅ Disk I/O de los nodos

**Lo que NO puedes ver (sin Container Insights):**
- ❌ Conteo de pods por namespace
- ❌ CPU/memoria por pod individual
- ❌ Logs de pods en CloudWatch Logs

**Para ver pods, usa kubectl (terminal) o EKS Console (navegador).**

---

## 10. Comandos Rápidos de Referencia

```bash
# Ver cuántos pods hay AHORA
kubectl get pods -n prodapp -l app=php-apache --no-headers | wc -l

# Ver HPA status (cuántas réplicas)
kubectl get hpa php-apache -n prodapp -o jsonpath='{.status.currentReplicas}'

# Ver CPU promedio de los pods
kubectl top pods -n prodapp -l app=php-apache --no-headers | awk '{sum+=$2} END {print sum/NR}'

# Ver distribución de pods por nodo
kubectl get pods -n prodapp -l app=php-apache -o wide --no-headers | awk '{print $7}' | sort | uniq -c
```

**Ejemplo de salida del último comando:**
```
2 ip-10-0-0-37.ec2.internal
1 ip-10-0-128-225.ec2.internal
1 ip-10-0-0-35.ec2.internal
```
Significa: 2 pods en nodo 1, 1 pod en nodo 2, 1 pod en nodo 3.

---

## 🎯 Resumen - Dónde Ver el Incremento de Pods

| Qué ver | Dónde | Comando |
|---------|-------|---------|
| **Número de pods** | Terminal | `kubectl get pods -n prodapp -l app=php-apache` |
| **HPA status (réplicas)** | Terminal | `kubectl get hpa -n prodapp` |
| **CPU por pod** | Terminal | `kubectl top pods -n prodapp -l app=php-apache` |
| **Eventos de escalamiento** | Terminal | `kubectl describe hpa php-apache -n prodapp` |
| **Pods en AWS Console** | Navegador | EKS Console → Workloads → prodapp namespace |
| **Métricas de nodos** | Navegador | CloudWatch Dashboard |
| **En tiempo real** | Terminal | `watch -n 2 kubectl get pods -n prodapp -l app=php-apache` |

---

## 💡 Tip Final

**Para la MEJOR experiencia visualizando el escalamiento:**

1. Abre 3 terminales con `watch`:
   - Terminal 1: `watch -n 2 kubectl get hpa -n prodapp`
   - Terminal 2: `watch -n 2 kubectl get pods -n prodapp -l app=php-apache`
   - Terminal 3: `watch -n 2 kubectl top pods -n prodapp -l app=php-apache`

2. Abre CloudWatch Dashboard en el navegador:
   - URL: https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
   - Rango: "Last 15 minutes"

3. En una 4ta terminal, ejecuta:
   ```bash
   kubectl apply -f k8s/stress-test-aggressive.yaml
   ```

4. **Observa simultáneamente:**
   - **Terminales:** Pods aumentando de 1 → 4
   - **CloudWatch:** CPU de nodos subiendo de 1% → 40%

**Así verás el escalamiento completo en tiempo real! 🚀**

---

**Última actualización:** 2025-11-03
**Cluster:** dev-autoscaling-context-eks
**Namespace:** prodapp
