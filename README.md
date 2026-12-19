# Media Jobs: plataforma web en Kubernetes y pruebas de autoescalado en AWS

Proyecto académico de Ciencia de la Computación (UNSA, 2025). Tiene tres partes:

1. **Una aplicación web** con frontend en Vue.js, una API REST en FastAPI y PostgreSQL.
2. **La infraestructura en AWS como código**, con Pulumi y TypeScript: red, clúster de Kubernetes (Amazon EKS) y base de datos.
3. **Una prueba de autoescalado** con Horizontal Pod Autoscaler (HPA), scripts de carga y monitoreo.

## Arquitectura

La infraestructura se define en [`pulumi/src/index.ts`](pulumi/src/index.ts):

| Parte | Servicio |
|---|---|
| Red | VPC con subredes públicas y privadas en dos zonas de disponibilidad |
| Cómputo | Amazon EKS con un grupo de nodos administrado (de 2 a 10 nodos en `dev`) |
| Base de datos | Amazon RDS para PostgreSQL, con almacenamiento cifrado |
| Imágenes | Amazon ECR |
| Claves | AWS Secrets Manager y roles de IAM para cuentas de servicio (IRSA) |
| Registros | Amazon CloudWatch, con Fluent Bit y el agente de CloudWatch |

La primera versión usaba ECS Fargate y Aurora. Después se cambió a EKS; los archivos `ecs-backend.ts`, `alb.ts` y `database.ts` quedaron de esa versión y `index.ts` ya no los usa.

## Autoescalado

La prueba usa `php-apache`, la aplicación de ejemplo de Kubernetes para HPA, en lugar de la aplicación web. Así la carga de CPU es fácil de controlar.

- De **1 a 5 réplicas**, con un objetivo de **50% de CPU**.
- Para subir puede duplicar las réplicas cada 15 segundos. Para bajar espera 60 segundos de estabilidad.
- Configuración: [`k8s/hpa-demo-complete.yaml`](k8s/hpa-demo-complete.yaml).

Con `kubectl` conectado a un clúster que tenga `metrics-server`:

```bash
kubectl apply -f k8s/hpa-demo-complete.yaml
bash scripts/test-autoscaling-aggressive.sh   # prueba completa, unos 4 minutos
```

Para hacerlo por pasos: `start-load-aggressive.sh`, `monitor-hpa.sh` y `stop-load-aggressive.sh`. Más detalles en [`scripts/README.md`](scripts/README.md).

## Correr la aplicación en local

Requiere Docker.

```bash
cp backend/.env.docker.example backend/.env.docker
docker compose up --build
```

Antes de levantarla, edita `backend/.env.docker`: `POSTGRES_PASSWORD` debe ser la misma que en `docker-compose.yml`, y `JWT_SECRET`, un valor propio.

- Frontend: http://localhost:5173
- API: http://localhost:8000 (documentación en `/docs`)

| Método | Ruta | Para qué sirve |
|---|---|---|
| GET | `/health` | Comprobar que la API responde |
| POST | `/auth/register` | Crear un usuario |
| POST | `/auth/login` | Iniciar sesión y obtener un token JWT |
| GET, POST | `/media` | Listar y registrar archivos |
| GET, POST | `/jobs` | Listar y crear trabajos |

Los archivos de `k8s/` numerados del `00` al `90` despliegan la misma aplicación en un clúster local, con imágenes construidas en la máquina.

## Desplegar la infraestructura

Crea recursos con costo en AWS. Requiere Pulumi, Node.js y credenciales de AWS.

```bash
cd pulumi
npm install
pulumi stack init mi-stack
pulumi config set aws:region us-east-1
pulumi config set projectName autoscaling-context
pulumi config set cidr 10.0.0.0/16
pulumi config set --secret dbPassword <contraseña>
pulumi config set --secret jwtSecret <valor>
pulumi preview
pulumi up
```

El resto de parámetros está en `Pulumi.dev.yaml`. Al terminar, Pulumi muestra cómo conectar `kubectl` e instalar `metrics-server`. Para borrar todo: `pulumi destroy`.

## Estructura

```
backend/    API en FastAPI
frontend/   Interfaz en Vue.js y Vuetify
app/        Otra copia de la API y el frontend, usada por GitHub Actions
pulumi/     Infraestructura en AWS
k8s/        Configuración de Kubernetes, autoescalado y registros
scripts/    Pruebas de carga y utilidades
```
