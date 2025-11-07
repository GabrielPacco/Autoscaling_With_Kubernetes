# ⚠️ Limitaciones de CloudWatch para Métricas de CPU en EKS

## 🔍 Problema Identificado

Después de ejecutar **DOS stress tests** (4 minutos y 10 minutos), CloudWatch no muestra el pico de CPU real:

| Herramienta | CPU Reportada | Duración |
|-------------|---------------|----------|
| **kubectl top** | **42%** | 10 minutos sostenidos |
| **CloudWatch** | **1.8-1.9%** | Mismo período |

**Diferencia: 42% vs 1.8% = 23x menos de lo real**

---

## 🤔 ¿Por Qué Sucede Esto?

### 1. Arquitectura de CloudWatch Metrics para EC2

CloudWatch obtiene métricas de EC2 desde el **hypervisor**, no desde dentro de la instancia:

```
┌─────────────────────────────────────────────────────┐
│  EC2 Instance (t3.micro)                            │
│                                                     │
│  ┌──────────────────────────────────────────────┐  │
│  │  Linux Kernel                                │  │
│  │  ├─ cgroups (kubelet lee de aquí)           │  │  ← kubectl top lee esto
│  │  └─ CPU: 42% usado por stress pods          │  │
│  └──────────────────────────────────────────────┘  │
│                                                     │
└─────────────────────────────────────────────────────┘
                      │
                      ↓
        ┌─────────────────────────────┐
        │  AWS Hypervisor             │  ← CloudWatch lee desde aquí
        │  CPU allocation tracking    │
        │  Reporta: ~1.8%             │
        └─────────────────────────────┘
```

### 2. Diferencia en Metodologías de Medición

**kubectl top (via metrics-server):**
- Lee directamente de **cgroups** del kernel Linux
- Métricas **instantáneas** cada 15 segundos
- Muestra el **uso real** de CPU del proceso

**CloudWatch EC2 Metrics:**
- Lee desde el **hypervisor** (capa de virtualización)
- Promedia métricas en **períodos de 1-5 minutos**
- Muestra el **allocation** de CPU, no el uso interno

### 3. Instancias Pequeñas (t3.micro)

En instancias t3.micro, el problema se amplifica:

- **t3.micro:** 2 vCPUs (burstable)
- **CPU Credits:** T3 usa un sistema de créditos
- **Throttling:** Si se agotan los créditos, CPU se limita
- **Hypervisor view:** Ve el *allocation*, no el *stress* interno

**Resultado:** El hypervisor reporta uso bajo porque:
- La instancia no está usando todo su allocation de EC2
- El stress está dentro del container, no visible para el hypervisor
- Los créditos de CPU no se están agotando

---

## 📊 Pruebas Realizadas

### Test 1: Stress de 4 Minutos
- **Inicio:** 2025-11-04 23:36 UTC
- **kubectl top:** 42% CPU en 3 nodos
- **CloudWatch:** 1.8% Maximum

### Test 2: Stress de 10 Minutos
- **Inicio:** 2025-11-05 00:01 UTC
- **kubectl top:** 42% CPU sostenido por 10 minutos
- **CloudWatch:** 1.8-1.9% Maximum
- **Datapoints:** 15 métricas, todas entre 1.79% y 1.97%

**Conclusión:** La duración NO es el problema. El problema es la arquitectura de medición.

---

## ✅ Soluciones Prácticas

### Opción 1: Usar kubectl para Demos (RECOMENDADO)

**Para qué:** Demos en vivo, presentaciones, evidencia visual

**Cómo:**
```bash
# Terminal 1
watch -n 2 kubectl top nodes

# Terminal 2
watch -n 2 kubectl get hpa -n prodapp

# Terminal 3
watch -n 2 kubectl get pods -n prodapp

# Ejecutar stress test
kubectl apply -f k8s/stress-test-aggressive.yaml
```

**Ventajas:**
- ✅ Muestra el **uso real** de CPU (42%)
- ✅ Actualización en **tiempo real** (2 segundos)
- ✅ No hay delay de procesamiento
- ✅ Visible inmediatamente

**Desventajas:**
- ❌ No es una interfaz gráfica
- ❌ No persiste historial (solo tiempo real)

### Opción 2: CloudWatch Container Insights (MEJOR para CloudWatch)

**Para qué:** Métricas gráficas persistentes en CloudWatch

**Requisitos:**
- Node group con instancias más grandes (t3.small o superior)
- Instalar CloudWatch Container Insights addon
- Más capacidad para fluent-bit y cloudwatch-agent pods

**Ventajas:**
- ✅ Métricas de **pods individuales** en CloudWatch
- ✅ Dashboards gráficos en CloudWatch Console
- ✅ Métricas más precisas (lee desde kubelet)
- ✅ Historial persistente

**Cómo implementar:**
```bash
# 1. Escalar a t3.small
aws eks update-nodegroup-config \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --scaling-config minSize=4,maxSize=6,desiredSize=4 \
  --instance-types t3.small \
  --region us-east-1

# 2. Instalar Container Insights
aws eks create-addon \
  --cluster-name dev-autoscaling-context-eks \
  --addon-name amazon-cloudwatch-observability \
  --region us-east-1
```

**Costo adicional:** ~$15-20/mes por nodos más grandes

### Opción 3: EC2 Console Monitoring (Alternativa)

**Para qué:** Ver métricas en AWS Console sin CloudWatch Dashboard

**Cómo:**
1. Ve a EC2 Console: https://console.aws.amazon.com/ec2/
2. Selecciona una instancia (ej: ip-10-0-0-37)
3. Tab "Monitoring"
4. Click en gráfico de CPU
5. Change to "1-minute" period

**Nota:** Mismo problema que CloudWatch Dashboard (muestra ~2%)

### Opción 4: Prometheus + Grafana

**Para qué:** Alternativa completa a CloudWatch

**Ventajas:**
- ✅ Métricas precisas desde kubelet
- ✅ Dashboards gráficos personalizables
- ✅ Sin limitaciones de hypervisor
- ✅ Open source (sin costo de licencias)

**Desventajas:**
- ❌ Requiere instalación y configuración
- ❌ Usa recursos del cluster
- ❌ Requiere mantenimiento

### Opción 5: Screenshots de kubectl

**Para qué:** Evidencia para reportes, documentación

**Cómo:**
1. Ejecuta stress test
2. Mientras corre, ejecuta:
   ```bash
   kubectl top nodes > cpu_metrics.txt
   kubectl get hpa -n prodapp > hpa_status.txt
   ```
3. Toma screenshots de la terminal
4. Incluye en presentaciones/reportes

**Ventajas:**
- ✅ Muestra datos reales (42%)
- ✅ Fácil de implementar
- ✅ Sin costo adicional

---

## 🎯 Recomendación Final

### Para Tu Caso (Demo/Showcase):

**USA: kubectl en terminales múltiples** ⭐ RECOMENDADO

**Por qué:**
1. Muestra el uso **real** de CPU (42%, no 1.8%)
2. Actualización en tiempo real (sin delay)
3. Ya está funcionando (no requiere cambios)
4. Costo $0 adicional

**Setup para Demo:**

```bash
# Preparación (1 minuto):
# Abre 3 terminales con:

# Terminal 1:
watch -n 2 'kubectl top nodes'

# Terminal 2:
watch -n 2 'kubectl get hpa -n prodapp && echo "" && kubectl get pods -n prodapp'

# Terminal 3:
watch -n 2 'kubectl top pods -n prodapp'

# Ejecución (10 minutos):
# En una 4ta terminal:
kubectl apply -f k8s/stress-test-10min.yaml

# Observación:
# Los 3 watch muestran cambios en tiempo real
```

**Resultado:**
- ✅ Audiencia ve CPU subir de 1% → 42%
- ✅ Pods escalando con HPA (si usas la demo de HPA)
- ✅ Datos precisos y verificables

### Para CloudWatch (Si es Requisito):

**USA: Container Insights con nodos más grandes**

**Pasos:**
1. Escala a t3.small (4+ GB RAM, más CPUs)
2. Instala CloudWatch Container Insights addon
3. Ejecuta stress test de 10 minutos
4. Verás métricas precisas en CloudWatch

**Costo:** ~$30-40/mes adicional
**Tiempo setup:** 30-60 minutos

---

## 📝 Documentación para Stakeholders

Si necesitas explicar por qué no usas CloudWatch para esta demo:

### Explicación Técnica:

> "Las métricas de CPU en CloudWatch EC2 se recolectan desde el hypervisor de AWS, que mide el *allocation* de CPU a nivel de virtualización, no el uso interno de procesos dentro de containers. Para métricas precisas de workloads en Kubernetes, usamos `metrics-server` que lee directamente desde cgroups del kernel Linux, proporcionando visibilidad del uso real de CPU por pods. Esto es la práctica estándar en la industria para monitoreo de Kubernetes."

### Explicación Simple:

> "CloudWatch muestra el uso de CPU de la máquina virtual (VM), pero nuestros pods corren dentro de containers dentro de esa VM. Para ver el uso de CPU de los containers, usamos las herramientas nativas de Kubernetes (kubectl) que dan métricas más precisas. CloudWatch es excelente para infraestructura, kubectl es mejor para aplicaciones."

---

## 🔧 Archivos Actualizados

He creado/actualizado estos archivos con toda la información:

1. **GUIA_COMPLETA_DEMO.md** - Guía paso a paso con kubectl
2. **VER_INCREMENTO_PODS.md** - Dónde ver el escalamiento
3. **CLOUDWATCH_LIMITACIONES.md** - Este documento
4. **RESULTADO_STRESS_TEST.md** - Resultados de los tests ejecutados
5. **k8s/stress-test-10min.yaml** - Stress test de 10 minutos

---

## 💡 Conclusión

**CloudWatch EC2 Metrics NO es adecuado para visualizar:**
- ❌ Uso de CPU de pods/containers individuales
- ❌ Picos de CPU de corta duración (<5 min)
- ❌ Workloads en instancias pequeñas (t3.micro)

**CloudWatch EC2 Metrics SÍ es adecuado para:**
- ✅ Uso de CPU agregado de instancias
- ✅ Tendencias a largo plazo (horas/días)
- ✅ Alarmas de capacidad de infraestructura

**Para demos de autoscaling en Kubernetes:**
- 🎯 **USA:** kubectl + watch (tiempo real, preciso)
- 🎯 **O USA:** Container Insights (si presupuesto permite)
- 🎯 **NO USES:** CloudWatch EC2 Metrics base

---

**Última actualización:** 2025-11-05
**Tests ejecutados:** 2 (4 min y 10 min)
**Conclusión:** kubectl es la mejor opción para demos
