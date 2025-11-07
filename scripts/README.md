# Scripts de Testing de Autoescalado

Scripts para probar el autoescalado horizontal de pods (HPA) en Kubernetes con carga agresiva.

## 📁 Scripts Disponibles

### 1. `test-autoscaling-aggressive.sh` - Test Completo Automatizado
**Descripción**: Ejecuta un ciclo completo de prueba de autoescalado con carga máxima.

**Uso**:
```bash
./scripts/test-autoscaling-aggressive.sh
```

**Duración**: ~4 minutos

**Qué hace**:
1. Muestra el estado inicial del cluster
2. Crea 5 generadores de carga intensiva
3. Monitorea el escalado ascendente (2 minutos)
4. Detiene los generadores de carga
5. Monitorea el escalado descendente (2 minutos)
6. Muestra un resumen final con eventos del HPA

---

### 2. `start-load-aggressive.sh` - Iniciar Carga Agresiva
**Descripción**: Crea 5 pods que generan carga HTTP intensiva contra la aplicación.

**Uso**:
```bash
./scripts/start-load-aggressive.sh
```

**Qué hace**:
- Crea 5 pods de tipo `busybox:1.28`
- Cada pod hace peticiones HTTP continuas sin pausa
- Los pods se etiquetan con `app=load-generator`

**Resultado esperado**:
- CPU del servicio sube a 200%+
- HPA escala de 1 a 5 réplicas en ~1 minuto

---

### 3. `stop-load-aggressive.sh` - Detener Carga
**Descripción**: Elimina todos los generadores de carga.

**Uso**:
```bash
bash scripts/stop-load-aggressive.sh
```

**Qué hace**:
- Elimina todos los pods con label `app=load-generator`
- Muestra el estado actual del HPA después de detener

**Resultado esperado**:
- CPU del servicio baja a 1%
- HPA reduce de 5 a 1 réplica en ~1-2 minutos

---

### 4. `monitor-hpa.sh` - Monitor en Tiempo Real
**Descripción**: Muestra el estado del HPA y pods en tiempo real.

**Uso**:
```bash
./scripts/monitor-hpa.sh
```

**Qué hace**:
- Actualiza la pantalla cada 5 segundos
- Muestra HPA status, pods y uso de recursos
- Presiona `Ctrl+C` para salir

---

## 🚀 Flujo de Trabajo Recomendado

### Opción A: Test Automatizado (Recomendado)
```bash
# Ejecuta todo el ciclo de prueba
./scripts/test-autoscaling-aggressive.sh
```

### Opción B: Control Manual
**Terminal 1** - Monitor:
```bash
./scripts/monitor-hpa.sh
```

**Terminal 2** - Control de carga:
```bash
# Iniciar carga
./scripts/start-load-aggressive.sh

# Esperar 1-2 minutos observando el monitor

# Detener carga
bash scripts/stop-load-aggressive.sh
```

---

## 📊 Comandos Manuales Directos

### Iniciar Carga Manualmente
```bash
for i in 1 2 3 4 5; do
  kubectl apply -f - <<EOF
apiVersion: v1
kind: Pod
metadata:
  name: load-gen-$i
  namespace: prodapp
  labels:
    app: load-generator
spec:
  containers:
  - name: load-gen
    image: busybox:1.28
    command: ["/bin/sh"]
    args: ["-c", "while true; do wget -q -O- http://php-apache.prodapp.svc.cluster.local; done"]
  restartPolicy: Never
EOF
done
```

### Detener Carga Manualmente
```bash
kubectl delete pods -n prodapp -l app=load-generator
```

### Ver Estado
```bash
# Ver HPA
kubectl get hpa -n prodapp

# Ver pods
kubectl get pods -n prodapp | grep php-apache

# Ver uso de recursos
kubectl top pods -n prodapp
```

---

## ⚡ Resultados Esperados

### Sin Carga
- **Réplicas**: 1
- **CPU**: ~1%
- **Pods**: 1 pod php-apache

### Con Carga Agresiva (5 generadores)
- **CPU inicial**: 200%+ (4x el umbral)
- **Después de 30s**: 3 réplicas
- **Después de 1 min**: 5 réplicas (máximo)
- **CPU distribuida**: ~100-150m por pod

### Después de Detener Carga
- **CPU baja a**: ~1%
- **Después de 30-60s**: Reduce a 2-3 réplicas
- **Después de 1-2 min**: Reduce a 1 réplica (mínimo)

---

## 🔧 Configuración del HPA

```yaml
Min replicas: 1
Max replicas: 5
Target CPU: 50%
Scale up policies:
  - 100% or 2 pods every 15 seconds
Scale down stabilization: 60 seconds
Scale down policies:
  - 50% every 15 seconds
```

---

## 📝 Notas

- Los scripts filtran el mensaje molesto "Asociación de archivo no encontrada para la extensión .py" de Git Bash
- La carga agresiva usa 5 pods simultáneos para garantizar que el HPA escale al máximo
- El tiempo de estabilización del HPA es de 60 segundos antes de reducir réplicas
- Los generadores de carga usan `busybox:1.28` por compatibilidad con Git Bash en Windows
