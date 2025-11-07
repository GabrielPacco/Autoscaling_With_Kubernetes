# Gu\u00eda de Monitoreo y M\u00e9tricas - EKS Cluster

## \ud83d\udcca D\u00f3nde Ver M\u00e9tricas y Logs

### 1. \ud83d\udcbb **Monitoreo desde kubectl (Tiempo Real)**

#### Ver M\u00e9tricas de Nodos
```bash
kubectl top nodes
```
**Muestra:** CPU y memoria utilizados por cada nodo en tiempo real.

**Ejemplo de salida:**
```
NAME                           CPU(cores)   CPU(%)   MEMORY(bytes)   MEMORY(%)
ip-10-0-0-37.ec2.internal      32m          1%       395Mi           74%
ip-10-0-128-225.ec2.internal   30m          1%       409Mi           77%
```

#### Ver M\u00e9tricas de Pods
```bash
# Todos los pods
kubectl top pods -A

# Pods en un namespace espec\u00edfico
kubectl top pods -n prodapp

# Ordenar por CPU
kubectl top pods -A --sort-by=cpu

# Ordenar por memoria
kubectl top pods -A --sort-by=memory
```

#### Ver Estado de HPA (Horizontal Pod Autoscaler)
```bash
# Ver todos los HPAs
kubectl get hpa -A

# Ver un HPA espec\u00edfico con detalles
kubectl describe hpa php-apache -n prodapp

# Monitoreo continuo del HPA (se actualiza cada 2 segundos)
watch -n 2 kubectl get hpa -n prodapp
```

**Ejemplo de salida:**
```
NAME         REFERENCE               TARGETS    MINPODS   MAXPODS   REPLICAS   AGE
php-apache   Deployment/php-apache   45%/50%    1         10        3          5m
```

**Explicaci\u00f3n:**
- `TARGETS`: Utilizaci\u00f3n actual de CPU / Target configurado
- `REPLICAS`: N\u00famero actual de r\u00e9plicas
- Cuando TARGETS > 50%, HPA escalar\u00e1 hacia arriba
- Cuando TARGETS < 50%, HPA escalar\u00e1 hacia abajo (despu\u00e9s del stabilizationWindow)

#### Ver Logs de Pods en Tiempo Real
```bash
# Logs de un pod espec\u00edfico
kubectl logs -f <pod-name> -n prodapp

# Logs de todos los pods de un deployment
kubectl logs -f deployment/php-apache -n prodapp

# \u00daltimas 100 l\u00edneas
kubectl logs --tail=100 <pod-name> -n prodapp

# Logs de los \u00faltimos 5 minutos
kubectl logs --since=5m <pod-name> -n prodapp
```

#### Ver Eventos del Cluster
```bash
# Todos los eventos
kubectl get events -A --sort-by='.lastTimestamp'

# Eventos de un namespace
kubectl get events -n prodapp --sort-by='.lastTimestamp'

# Solo eventos de tipo Warning
kubectl get events -A --field-selector type=Warning
```

---

### 2. \u2601\ufe0f **AWS Console - CloudWatch Logs**

**URL:** https://console.aws.amazon.com/cloudwatch/

#### Logs del Control Plane (EKS)
1. Ve a **CloudWatch > Log groups**
2. Busca: `/aws/eks/dev-autoscaling-context-eks/cluster`
3. Encontrar\u00e1s estos log streams:
   - `kube-apiserver` - API server logs
   - `kube-controller-manager` - Controller logs
   - `kube-scheduler` - Scheduler logs
   - `authenticator` - Authentication logs
   - `audit` - Audit logs

#### Ver Logs Espec\u00edficos:
```bash
# Desde AWS CLI
aws logs tail /aws/eks/dev-autoscaling-context-eks/cluster --follow --region us-east-1
```

---

### 3. \u2601\ufe0f **AWS Console - EKS Dashboard**

**URL:** https://console.aws.amazon.com/eks/home?region=us-east-1

#### Vista del Cluster:
1. **Clusters > dev-autoscaling-context-eks**
2. Pesta\u00f1as disponibles:
   - **Overview**: Estado general, versi\u00f3n de Kubernetes, endpoint
   - **Workloads**: Ver todos los Deployments, Pods, Services
   - **Configuration**: Add-ons, IAM, logging
   - **Compute**: Node groups, status, instance types
   - **Networking**: VPC, subnets, security groups
   - **Logging**: Ver qu\u00e9 logs est\u00e1n habilitados

#### Ver Pods en EKS Console:
1. **Clusters > dev-autoscaling-context-eks > Resources > Workloads**
2. Ver todos los pods por namespace
3. Click en un pod para ver:
   - Estado (Running, Pending, Failed)
   - Nodo donde est\u00e1 ejecut\u00e1ndose
   - Recursos (CPU/memoria requests y limits)
   - Logs (redirige a CloudWatch Logs)\n\n**NOTA:** Los logs de pods individuales requieren CloudWatch Container Insights (no instalado debido a limitaciones de capacidad con t3.micro x3).\n\n---\n\n### 4. \ud83d\udcc8 **AWS Console - CloudWatch Metrics**\n\n**URL:** https://console.aws.amazon.com/cloudwatch/home?region=us-east-1#metricsV2:\n\n#### M\u00e9tricas Disponibles:\n\n**Namespace: AWS/EKS**\n- No requiere Container Insights\n- M\u00e9tricas del control plane\n\n**Namespace: ContainerInsights** (requiere Container Insights instalado)\n- M\u00e9tricas de pods, nodos, namespaces\n- CPU, memoria, network, disk\n\n#### Ver M\u00e9tricas desde AWS CLI:\n```bash\n# Listar m\u00e9tricas disponibles para EKS\naws cloudwatch list-metrics \\\n  --namespace AWS/EKS \\\n  --region us-east-1\n\n# Ver CPU de un nodo espec\u00edfico\naws cloudwatch get-metric-statistics \\\n  --namespace ContainerInsights \\\n  --metric-name pod_cpu_utilization \\\n  --dimensions Name=ClusterName,Value=dev-autoscaling-context-eks \\\n  --start-time 2025-01-01T00:00:00Z \\\n  --end-time 2025-01-01T01:00:00Z \\\n  --period 300 \\\n  --statistics Average \\\n  --region us-east-1\n```\n\n---\n\n### 5. \ud83d\udd0d **AWS Console - EC2 Instances (Nodos)**\n\n**URL:** https://console.aws.amazon.com/ec2/home?region=us-east-1#Instances:\n\n#### Filtrar Nodos del Cluster:\n1. En la consola de EC2, busca instancias con tag:\n   - `kubernetes.io/cluster/dev-autoscaling-context-eks = owned`\n2. Ver m\u00e9tricas de la instancia:\n   - CPU Utilization\n   - Network In/Out\n   - Disk Read/Write\n3. Click en una instancia > **Monitoring** tab\n4. Click en **View all CloudWatch metrics**\n\n---\n\n### 6. \ud83d\udcca **CloudWatch Dashboards Recomendados**\n\n#### Crear Dashboard Personalizado:\n\n1. Ve a **CloudWatch > Dashboards > Create dashboard**\n2. Agrega widgets para:\n\n**Widget 1: Node CPU Utilization**\n```\nNamespace: AWS/EC2\nMetric: CPUUtilization\nDimensions: InstanceId (selecciona tus nodos)\n```\n\n**Widget 2: Node Memory (desde metrics-server via kubectl)**\n- No disponible directamente en CloudWatch sin Container Insights\n- Usa `kubectl top nodes` para monitoreo en tiempo real\n\n**Widget 3: Pod Count**\n```\nNamespace: ContainerInsights\nMetric: pod_number_of_containers\nDimensions: ClusterName=dev-autoscaling-context-eks\n```\n\n---\n\n### 7. \ud83d\udee0\ufe0f **Comandos \u00datiles para Debugging**\n\n#### Ver por qu\u00e9 un pod no est\u00e1 ejecut\u00e1ndose:\n```bash\nkubectl describe pod <pod-name> -n prodapp\n# Revisa la secci\u00f3n \"Events\" al final\n```\n\n#### Ver capacidad de recursos disponibles:\n```bash\n# Ver capacidad total y allocatable de cada nodo\nkubectl describe nodes | grep -A 5 \"Allocated resources\"\n\n# Ver cu\u00e1ntos pods puede ejecutar cada nodo\nkubectl get nodes -o json | jq '.items[] | {name: .metadata.name, capacity: .status.capacity.pods, allocatable: .status.allocatable.pods}'\n```\n\n#### Ver todos los pods y su ubicaci\u00f3n (nodo):\n```bash\nkubectl get pods -A -o wide\n```\n\n#### Ver eventos de escalamiento del HPA:\n```bash\nkubectl describe hpa php-apache -n prodapp | grep -A 10 Events\n```\n\n---\n\n### 8. \ud83d\udea8 **Alertas Recomendadas (CloudWatch Alarms)**\n\n#### Crear alarma de CPU alta en nodos:\n```bash\naws cloudwatch put-metric-alarm \\\n  --alarm-name eks-node-cpu-high \\\n  --alarm-description \"Alert when node CPU > 80%\" \\\n  --metric-name CPUUtilization \\\n  --namespace AWS/EC2 \\\n  --statistic Average \\\n  --period 300 \\\n  --threshold 80 \\\n  --comparison-operator GreaterThanThreshold \\\n  --evaluation-periods 2 \\\n  --region us-east-1\n```\n\n#### Crear alarma de pods en estado Failed:\n```bash\n# Requiere Container Insights\naws cloudwatch put-metric-alarm \\\n  --alarm-name eks-pod-failures \\\n  --alarm-description \"Alert when pods are failing\" \\\n  --metric-name pod_status_failed \\\n  --namespace ContainerInsights \\\n  --dimensions Name=ClusterName,Value=dev-autoscaling-context-eks \\\n  --statistic Sum \\\n  --period 60 \\\n  --threshold 1 \\\n  --comparison-operator GreaterThanOrEqualToThreshold \\\n  --evaluation-periods 1 \\\n  --region us-east-1\n```\n\n---\n\n## \ud83d\udd04 Demo de HPA en Acci\u00f3n\n\n### Deployment de Prueba Creado:\n- **Namespace**: `prodapp`\n- **Deployment**: `php-apache`\n- **HPA Config**:\n  - Min replicas: 1\n  - Max replicas: 10\n  - Target CPU: 50%\n\n### Generar Carga para Activar HPA:\n\n#### Opci\u00f3n 1: Load Generator en Kubernetes\n```bash\n# Crear pod de carga\nkubectl run -i --tty load-generator --rm --image=busybox --restart=Never -n prodapp -- /bin/sh\n\n# Dentro del pod, ejecutar:\nwhile true; do wget -q -O- http://php-apache; done\n```\n\n#### Opci\u00f3n 2: M\u00faltiples generadores de carga\n```bash\n# Terminal 1: Iniciar generador 1\nkubectl run load-gen-1 --image=busybox --restart=Never -n prodapp -- /bin/sh -c \"while true; do wget -q -O- http://php-apache; done\"\n\n# Terminal 2: Iniciar generador 2\nkubectl run load-gen-2 --image=busybox --restart=Never -n prodapp -- /bin/sh -c \"while true; do wget -q -O- http://php-apache; done\"\n\n# Terminal 3: Monitorear HPA\nwatch -n 2 kubectl get hpa -n prodapp\n```\n\n### Qu\u00e9 Esperar:\n1. **Inicialmente**: 1 r\u00e9plica, CPU bajo\n2. **Despu\u00e9s de 15-30 segundos de carga**: CPU sube > 50%\n3. **HPA escala hacia arriba**: Crea nuevas r\u00e9plicas (hasta 10)\n4. **Cuando detienes la carga**: CPU baja\n5. **Despu\u00e9s de 5 minutos (stabilizationWindow)**: HPA escala hacia abajo\n\n### Comandos de Monitoreo durante la Demo:\n```bash\n# Terminal 1: Ver HPA\nwatch -n 2 kubectl get hpa -n prodapp\n\n# Terminal 2: Ver pods\nwatch -n 2 kubectl get pods -n prodapp\n\n# Terminal 3: Ver m\u00e9tricas de CPU\nwatch -n 2 kubectl top pods -n prodapp\n\n# Terminal 4: Ver eventos\nkubectl get events -n prodapp -w\n```\n\n---\n\n## \ud83d\udcdd Resumen de Herramientas\n\n| Herramienta | Cu\u00e1ndo Usar | Comando/URL |\n|------------|-------------|-------------|\n| **kubectl top** | M\u00e9tricas en tiempo real de CPU/memoria | `kubectl top nodes` / `kubectl top pods -A` |\n| **kubectl get events** | Ver eventos del cluster | `kubectl get events -A --sort-by='.lastTimestamp'` |\n| **kubectl logs** | Ver logs de pods | `kubectl logs -f <pod-name> -n prodapp` |\n| **kubectl describe hpa** | Ver detalles y eventos del HPA | `kubectl describe hpa php-apache -n prodapp` |\n| **EKS Console** | Vista general del cluster y workloads | https://console.aws.amazon.com/eks/ |\n| **CloudWatch Logs** | Logs del control plane | https://console.aws.amazon.com/cloudwatch/ |\n| **CloudWatch Metrics** | M\u00e9tricas hist\u00f3ricas y dashboards | https://console.aws.amazon.com/cloudwatch/ |\n| **EC2 Console** | M\u00e9tricas de instancias (nodos) | https://console.aws.amazon.com/ec2/ |\n\n---\n\n## \u26a0\ufe0f Limitaciones Actuales\n\n### CloudWatch Container Insights No Instalado\n**Raz\u00f3n:** Los nodos t3.micro tienen un l\u00edmite de ~4 pods por nodo debido a restricciones de ENI (Elastic Network Interface). Con los pods del sistema (aws-node, coredns, kube-proxy, metrics-server, aws-load-balancer-controller) ya consumiendo la capacidad, no hay espacio para el CloudWatch agent DaemonSet.\n\n**Impacto:**\n- \u274c No hay m\u00e9tricas de pods en CloudWatch Metrics\n- \u274c No hay logs de pods en CloudWatch Logs (usa `kubectl logs` en su lugar)\n- \u2705 M\u00e9tricas de nodos disponibles en EC2 CloudWatch\n- \u2705 Logs del control plane disponibles en CloudWatch Logs\n- \u2705 **metrics-server funcional** para HPA y `kubectl top`\n\n**Soluci\u00f3n (si se necesita Container Insights):**\n1. Usar tipos de instancia m\u00e1s grandes (t3.small, t3.medium, m5.large)\n2. O reducir componentes del sistema\n3. O usar Fargate para pods adicionales\n\n---\n\n## \ud83c\udfaf Conclusi\u00f3n\n**Para monitoreo en tiempo real y debugging diario:**\n- Usa `kubectl top`, `kubectl get events`, `kubectl logs`\n- Estas herramientas son suficientes para la mayor\u00eda de casos de uso\n\n**Para monitoreo hist\u00f3rico y dashboards:**\n- Usa CloudWatch Logs (control plane)\n- Usa CloudWatch Metrics + EC2 (nodos)\n- Considera instalar Container Insights si necesitas m\u00e9tricas detalladas de pods\n\n**Para HPA y autoscaling:**\n- metrics-server est\u00e1 instalado y funcional\n- HPA funciona correctamente sin Container Insights\n- Usa `kubectl get hpa` y `kubectl describe hpa` para monitoreo\n