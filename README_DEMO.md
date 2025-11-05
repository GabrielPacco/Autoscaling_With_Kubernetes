# 🚀 Demo de Autoscaling en EKS - Guías Completas

Este repositorio contiene todo lo necesario para ejecutar y visualizar una demo completa de autoscaling con Horizontal Pod Autoscaler (HPA) en Amazon EKS.

---

## 📁 Archivos Incluidos

### 📘 Guías de Usuario

| Archivo | Descripción | Cuándo Usarlo |
|---------|-------------|---------------|
| **GUIA_COMPLETA_DEMO.md** | Guía paso a paso con TODOS los comandos | ⭐ **EMPIEZA AQUÍ** - Tu guía principal |
| **VER_INCREMENTO_PODS.md** | Cómo ver el escalamiento de pods en detalle | Ver dónde y cómo se incrementan los pods |
| **CLOUDWATCH_SETUP.md** | Configuración completa de CloudWatch | Configurar dashboards y métricas |
| **COMO_VER_METRICAS_CLOUDWATCH.md** | Cómo visualizar métricas gráficamente | Ver gráficos en CloudWatch Console |
| **INSTRUCCIONES_CLOUDWATCH.txt** | Instrucciones específicas para CloudWatch | Referencia rápida de CloudWatch |

### 🔧 Scripts de Automatización

| Archivo | Descripción | Cómo Ejecutarlo |
|---------|-------------|----------------|
| **demo-script.sh** | Script automático para Linux/Mac | `bash demo-script.sh` |
| **demo-script.ps1** | Script automático para Windows | `.\demo-script.ps1` |

### ⚙️ Manifiestos de Kubernetes

| Archivo | Descripción | Uso |
|---------|-------------|-----|
| **k8s/hpa-demo-complete.yaml** | Deployment + Service + HPA + Load test | `kubectl apply -f k8s/hpa-demo-complete.yaml` |
| **k8s/stress-test-aggressive.yaml** | Stress test CPU intensivo | `kubectl apply -f k8s/stress-test-aggressive.yaml` |
| **k8s/demo-hpa.yaml** | Solo HPA (sin load test) | Para configuración personalizada |
| **k8s/load-test.yaml** | Solo load test | Ejecutar load test separado |

### 📊 Configuraciones de CloudWatch

| Archivo | Descripción |
|---------|-------------|
| **cloudwatch-dashboard.json** | Dashboard básico |
| **cloudwatch-dashboard-detailed.json** | Dashboard con métricas específicas por nodo |

### 📋 Reportes de Infraestructura

| Archivo | Descripción |
|---------|-------------|
| **DEPLOY_REPORT.md** | Reporte completo de la infraestructura desplegada |
| **MONITORING_GUIDE.md** | Guía de monitoreo del cluster |

---

## 🎯 Inicio Rápido

### Opción 1: Script Automatizado (Recomendado)

**En Linux/Mac:**
```bash
chmod +x demo-script.sh
./demo-script.sh
```

**En Windows (PowerShell):**
```powershell
Set-ExecutionPolicy -Scope Process -ExecutionPolicy Bypass
.\demo-script.ps1
```

**Qué hace el script:**
1. ✅ Verifica que el cluster esté activo
2. ✅ Despliega la aplicación con HPA
3. ✅ Muestra el estado baseline
4. ✅ Ejecuta stress test
5. ✅ Monitorea en tiempo real (4 minutos)
6. ✅ Muestra resultados
7. ✅ Verifica métricas en CloudWatch
8. ✅ Opción de limpieza

### Opción 2: Manual (Siguiendo la Guía)

1. **Lee la guía principal:**
   ```
   GUIA_COMPLETA_DEMO.md
   ```

2. **Copia y pega los comandos** en tu terminal

3. **Abre CloudWatch Dashboard** en tu navegador mientras ejecutas

---

## 📊 Visualización del Escalamiento

### En la Terminal (kubectl)

```bash
# Terminal 1: Ver HPA
watch -n 2 kubectl get hpa -n prodapp

# Terminal 2: Ver Pods
watch -n 2 kubectl get pods -n prodapp -l app=php-apache

# Terminal 3: Ver CPU
watch -n 2 kubectl top pods -n prodapp -l app=php-apache
```

### En CloudWatch Dashboard

**URL:**
```
https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#dashboards:name=EKS-Media-Jobs-Dashboard
```

**Configuración:**
- Rango: "Last 15 minutes"
- Auto-refresh: ON

**Lo que verás:**
- 📈 CPU de nodos: 1% → 40-45% → 1%
- 📊 Network traffic aumenta durante el test
- 🔄 Métricas en tiempo real

### En AWS Console (EKS)

**URL:**
```
https://console.aws.amazon.com/eks/home?region=us-east-1#/clusters/dev-autoscaling-context-eks
```

**Navegación:**
1. Click en "Resources" tab
2. Click en "Workloads"
3. Selecciona namespace "prodapp"
4. Verás: Deployments, Pods, ReplicaSets

---

## 🧪 Tipos de Tests Disponibles

### Test 1: Load Test Suave (HPA Demo)

**Propósito:** Demostrar el escalamiento del HPA

**Comando:**
```bash
kubectl apply -f k8s/hpa-demo-complete.yaml
```

**Qué hace:**
- 3 pods generan requests HTTP
- Duración: 3 minutos
- CPU por pod php-apache: ~200m
- HPA escala: 1 → 3-4 pods

**Visualización:**
- ✅ kubectl: Claro (cambio de 1 → 4 pods)
- ⚠️ CloudWatch: Sutil (CPU nodos: ~1% → ~5%)

### Test 2: Stress Test Agresivo (CloudWatch Visible)

**Propósito:** Ver cambios DRAMÁTICOS en CloudWatch

**Comando:**
```bash
kubectl apply -f k8s/stress-test-aggressive.yaml
```

**Qué hace:**
- 4 pods con CPU intensivo (stress)
- Duración: 4 minutos
- CPU por pod: ~800m
- Carga total: ~3200m CPU

**Visualización:**
- ✅ kubectl: Claro (nodos pasan de 1% → 42% CPU)
- ✅ CloudWatch: MUY VISIBLE (gráfico muestra pico claro)

**⭐ RECOMENDADO para demostrar en CloudWatch**

---

## 📖 Flujo de la Demo

### Paso 1: Verificación (2 minutos)
```bash
kubectl get nodes
kubectl get pods -n kube-system
```

### Paso 2: Despliegue (2 minutos)
```bash
kubectl apply -f k8s/hpa-demo-complete.yaml
kubectl get hpa -n prodapp
```

### Paso 3: Baseline (1 minuto)
```bash
kubectl get pods -n prodapp
kubectl top nodes
```

### Paso 4: Abrir CloudWatch (1 minuto)
- Abre dashboard en navegador
- Configura "Last 15 minutes"
- Habilita auto-refresh

### Paso 5: Ejecutar Stress Test (1 minuto)
```bash
kubectl apply -f k8s/stress-test-aggressive.yaml
```

### Paso 6: Observar (4 minutos)
- **Terminal:** Ver pods escalando
- **CloudWatch:** Ver CPU subiendo

### Paso 7: Resultados (2 minutos)
```bash
kubectl describe hpa php-apache -n prodapp
kubectl get events -n prodapp
```

**Total: ~13 minutos**

---

## 🎓 Conceptos Clave

### HPA (Horizontal Pod Autoscaler)
- **Qué es:** Controlador que escala automáticamente el número de pods
- **Basado en:** CPU utilization (en este caso: target 50%)
- **Cómo funciona:**
  - Si CPU > 50% → Crea más pods
  - Si CPU < 50% (por 60s) → Elimina pods
- **Límites:** Min 1 pod, Max 5 pods

### Pods
- **Qué son:** Instancias de tu aplicación (containers)
- **Cuántos:** 1 en estado idle, hasta 5 bajo carga
- **Ubicación:** Distribuidos en los 4 nodos del cluster

### Nodos
- **Qué son:** Servidores (EC2 instances) que ejecutan pods
- **Cuántos:** 4x t3.micro en este cluster
- **Capacidad:** ~4 pods por nodo (limitación t3.micro)

### Métricas
- **metrics-server:** Recolecta CPU/memoria de pods → Usado por HPA
- **CloudWatch:** Recolecta métricas de nodos EC2 → Usado para dashboards

---

## 🔧 Comandos de Referencia Rápida

### Ver Estado
```bash
kubectl get nodes                     # Ver nodos
kubectl get pods -A                   # Ver todos los pods
kubectl get hpa -n prodapp            # Ver HPA
kubectl top nodes                     # CPU/Memoria de nodos
kubectl top pods -n prodapp           # CPU/Memoria de pods
```

### Ejecutar Tests
```bash
# Load test suave (HPA demo)
kubectl apply -f k8s/hpa-demo-complete.yaml

# Stress test agresivo (CloudWatch visible)
kubectl apply -f k8s/stress-test-aggressive.yaml
```

### Monitoreo en Tiempo Real
```bash
# Ver HPA
watch -n 2 kubectl get hpa -n prodapp

# Ver Pods
watch -n 2 kubectl get pods -n prodapp -l app=php-apache

# Ver CPU
watch -n 2 kubectl top nodes
```

### Limpieza
```bash
# Limpiar jobs
kubectl delete job load-generator -n prodapp
kubectl delete job cpu-stress -n prodapp

# Limpiar todo
kubectl delete -f k8s/hpa-demo-complete.yaml
```

---

## 🐛 Troubleshooting

### HPA muestra "unknown"
**Problema:** `TARGETS: <unknown>/50%`

**Solución:**
```bash
# Verificar metrics-server
kubectl get pods -n kube-system | grep metrics-server

# Reiniciar si es necesario
kubectl rollout restart deployment metrics-server -n kube-system
```

### Pods en "Pending"
**Problema:** Pods no arrancan (quedan en Pending)

**Causa:** Nodos llenos (capacidad insuficiente)

**Solución 1:** Limpiar pods Completed
```bash
kubectl delete job cpu-stress load-generator -n prodapp
```

**Solución 2:** Escalar node group
```bash
aws eks update-nodegroup-config \
  --cluster-name dev-autoscaling-context-eks \
  --nodegroup-name dev-autoscaling-context-eks-nodes \
  --scaling-config minSize=5,maxSize=6,desiredSize=5 \
  --region us-east-1
```

### No veo métricas en CloudWatch
**Problema:** Dashboard vacío o sin datos

**Soluciones:**
1. Ajusta rango a "Last 15 minutes"
2. Espera 5 minutos (CloudWatch tiene delay)
3. Verifica Detailed Monitoring:
   ```bash
   aws ec2 monitor-instances \
     --instance-ids i-01ed17c9c3cfca72f i-0445d8edf1ffb4fb4 \
     --region us-east-1
   ```

### watch: command not found (Windows)
**Problema:** `watch` no existe en Windows

**Solución:** Usa PowerShell alternativa
```powershell
while ($true) { cls; kubectl get pods -n prodapp; Start-Sleep -Seconds 2 }
```

---

## 📚 Recursos Adicionales

### Documentación Oficial
- [Kubernetes HPA](https://kubernetes.io/docs/tasks/run-application/horizontal-pod-autoscale/)
- [Amazon EKS](https://docs.aws.amazon.com/eks/)
- [CloudWatch Dashboards](https://docs.aws.amazon.com/AmazonCloudWatch/latest/monitoring/CloudWatch_Dashboards.html)

### Archivos de Este Repo
- **GUIA_COMPLETA_DEMO.md** - Tu mejor amigo 🤝
- **VER_INCREMENTO_PODS.md** - Dónde ver los pods
- **CLOUDWATCH_SETUP.md** - Todo sobre CloudWatch
- **DEPLOY_REPORT.md** - Info de infraestructura

---

## 💡 Tips para la Demo

1. **Siempre abre CloudWatch ANTES** de ejecutar el stress test
2. **Usa múltiples terminales** para ver HPA, pods y CPU simultáneamente
3. **Usa stress test agresivo** para CloudWatch (más visible)
4. **Espera 5 minutos** después del test para que CloudWatch procese
5. **Limpia jobs completados** para liberar capacidad

---

## 🎯 Objetivo de la Demo

**Demostrar:**
- ✅ HPA escala pods automáticamente basado en CPU
- ✅ La carga se distribuye entre múltiples pods
- ✅ CloudWatch captura y visualiza métricas en tiempo real
- ✅ El sistema es production-ready y autoescalable

**Audiencia:**
- Desarrolladores interesados en Kubernetes
- Equipos de DevOps evaluando EKS
- Presentaciones de arquitectura cloud
- Demos de infraestructura como código

---

## 🚀 Próximos Pasos

Después de completar la demo:

1. **Explorar configuraciones de HPA:**
   - Cambiar target CPU de 50% a 70%
   - Ajustar min/max replicas
   - Agregar métricas de memoria

2. **Configurar alarmas de CloudWatch:**
   - CPU alta en nodos (>80%)
   - Pods en estado Failed
   - RDS conexiones altas

3. **Implementar tu aplicación real:**
   - Reemplazar php-apache con tu app
   - Configurar HPA para tus necesidades
   - Ajustar resource requests/limits

4. **Optimizar costos:**
   - Usar Spot instances para nodes
   - Configurar Cluster Autoscaler
   - Implementar pod disruption budgets

---

## 📞 Soporte

Si encuentras problemas:

1. **Revisa las guías:** Especialmente GUIA_COMPLETA_DEMO.md sección Troubleshooting
2. **Verifica logs:** `kubectl logs <pod-name> -n prodapp`
3. **Verifica eventos:** `kubectl get events -n prodapp`
4. **Revisa DEPLOY_REPORT.md** para info de infraestructura

---

## ✨ Créditos

**Cluster:** dev-autoscaling-context-eks
**Región:** us-east-1
**Stack:** dev-autoscaling-context
**Autor:** Claude Code (Anthropic)
**Fecha:** 2025-11-03

---

**¡Disfruta de la demo! 🎉**
