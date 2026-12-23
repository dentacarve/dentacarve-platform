resource "aws_ecr_repository" "repo" {
  for_each             = toset(["api", "workers-py", "krakend", "web"])
  name                 = "${local.name}/${each.key}"
  image_tag_mutability = "IMMUTABLE"
  image_scanning_configuration { scan_on_push = true }
}

resource "aws_ecs_cluster" "main" {
  name = local.name
  setting {
    name  = "containerInsights"
    value = "enabled"
  }
}

# Service Connect: tasks reach each other at <name>.<namespace> (no internal ALB).
resource "aws_service_discovery_http_namespace" "main" {
  name = local.ns
}

resource "aws_cloudwatch_log_group" "svc" {
  for_each          = toset(["api", "worker", "workers-py", "krakend", "migrate"])
  name              = "/ecs/${local.name}/${each.key}"
  retention_in_days = var.log_retention_days
}

locals {
  image = { for k, r in aws_ecr_repository.repo : k => "${r.repository_url}:${var.image_tag}" }

  api_env = [
    { name = "NODE_ENV", value = "production" },
    { name = "PUBLIC_API_URL", value = "https://api.${var.domain}" },
    { name = "CORS_ORIGINS", value = join(",", var.cors_origins) },
    { name = "AWS_REGION", value = var.region },
    { name = "STORAGE_DRIVER", value = "s3" },
    { name = "S3_BUCKET", value = aws_s3_bucket.files.bucket },
    { name = "JOB_QUEUE_DRIVER", value = "sqs" },
    { name = "SQS_QUEUE_URL", value = aws_sqs_queue.jobs.url },
    { name = "SQS_DLQ_URL", value = aws_sqs_queue.jobs_dlq.url },
    { name = "EMAIL_PROVIDER", value = "ses" },
    { name = "EMAIL_FROM", value = var.email_from },
    { name = "SES_CONFIGURATION_SET", value = aws_sesv2_configuration_set.main.configuration_set_name },
    { name = "WORKER_URL", value = local.worker_url },
    # The long-running worker service drains the queue; no QStash / in-process timer on AWS.
    { name = "DISABLE_INPROCESS_SCHEDULER", value = "true" },
    { name = "LOG_LEVEL", value = "info" },
    { name = "APP_VERSION", value = var.image_tag },
  ]

  log = { for k, g in aws_cloudwatch_log_group.svc : k => {
    logDriver = "awslogs"
    options = {
      awslogs-group         = g.name
      awslogs-region        = var.region
      awslogs-stream-prefix = k
    }
  } }
}

# ── API ──────────────────────────────────────────────────────────────
resource "aws_ecs_task_definition" "api" {
  family                   = "${local.name}-api"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.api.cpu
  memory                   = var.api.memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.app.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }
  container_definitions = jsonencode([{
    name             = "api"
    image            = local.image["api"]
    essential        = true
    portMappings     = [{ name = "api", containerPort = 4000, protocol = "tcp" }]
    environment      = concat(local.api_env, [{ name = "PORT", value = "4000" }])
    secrets          = local.api_secrets
    logConfiguration = local.log["api"]
    healthCheck = {
      command     = ["CMD-SHELL", "node -e \"fetch('http://127.0.0.1:4000/v1/health').then(r=>process.exit(r.ok?0:1)).catch(()=>process.exit(1))\""]
      interval    = 30
      timeout     = 5
      retries     = 3
      startPeriod = 30
    }
  }])
}

resource "aws_ecs_service" "api" {
  name            = "api"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.api.arn
  desired_count   = var.api.desired
  launch_type     = "FARGATE"
  network_configuration {
    subnets         = module.vpc.private_subnets
    security_groups = [aws_security_group.tasks.id]
  }
  service_connect_configuration {
    enabled   = true
    namespace = aws_service_discovery_http_namespace.main.arn
    service {
      port_name = "api"
      client_alias {
        port     = 4000
        dns_name = "api.${local.ns}"
      }
    }
  }
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }
  lifecycle { ignore_changes = [desired_count] } # autoscaling owns it
}

resource "aws_appautoscaling_target" "api" {
  service_namespace  = "ecs"
  resource_id        = "service/${aws_ecs_cluster.main.name}/${aws_ecs_service.api.name}"
  scalable_dimension = "ecs:service:DesiredCount"
  min_capacity       = var.api.min
  max_capacity       = var.api.max
}

resource "aws_appautoscaling_policy" "api_cpu" {
  name               = "${local.name}-api-cpu"
  policy_type        = "TargetTrackingScaling"
  service_namespace  = aws_appautoscaling_target.api.service_namespace
  resource_id        = aws_appautoscaling_target.api.resource_id
  scalable_dimension = aws_appautoscaling_target.api.scalable_dimension
  target_tracking_scaling_policy_configuration {
    target_value = 60
    predefined_metric_specification { predefined_metric_type = "ECSServiceAverageCPUUtilization" }
  }
}

# ── Queue worker (same image, src/worker.ts) ─────────────────────────
resource "aws_ecs_task_definition" "worker" {
  family                   = "${local.name}-worker"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.worker.cpu
  memory                   = var.worker.memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.app.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }
  container_definitions = jsonencode([{
    name             = "worker"
    image            = local.image["api"]
    essential        = true
    command          = ["node", "dist/worker.js"]
    stopTimeout      = 120
    environment      = concat(local.api_env, [{ name = "WORKER_RUN_CRON", value = "true" }])
    secrets          = local.api_secrets
    logConfiguration = local.log["worker"]
  }])
}

resource "aws_ecs_service" "worker" {
  name            = "worker"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.worker.arn
  desired_count   = var.worker.desired
  launch_type     = "FARGATE"
  network_configuration {
    subnets         = module.vpc.private_subnets
    security_groups = [aws_security_group.tasks.id]
  }
  service_connect_configuration {
    enabled   = true
    namespace = aws_service_discovery_http_namespace.main.arn
  }
}

# One-off migration task: run before every deploy (CI: aws ecs run-task … migrate).
resource "aws_ecs_task_definition" "migrate" {
  family                   = "${local.name}-migrate"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = 256
  memory                   = 512
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.app.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }
  container_definitions = jsonencode([{
    name             = "migrate"
    image            = local.image["api"]
    essential        = true
    command          = ["npx", "prisma", "migrate", "deploy"]
    environment      = local.api_env
    secrets          = local.api_secrets
    logConfiguration = local.log["migrate"]
  }])
}

# ── Python workers (mesh previews, DICOM) ────────────────────────────
resource "aws_ecs_task_definition" "workers_py" {
  family                   = "${local.name}-workers-py"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.workers_py.cpu
  memory                   = var.workers_py.memory
  execution_role_arn       = aws_iam_role.execution.arn
  task_role_arn            = aws_iam_role.workers_py.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "X86_64" # scientific wheels (scipy, fast-simplification) are x86-first
  }
  container_definitions = jsonencode([{
    name             = "workers-py"
    image            = local.image["workers-py"]
    essential        = true
    portMappings     = [{ name = "workers", containerPort = 4100, protocol = "tcp" }]
    secrets          = [{ name = "WORKER_SHARED_SECRET", valueFrom = "${aws_secretsmanager_secret.app.arn}:WORKER_SHARED_SECRET::" }]
    logConfiguration = local.log["workers-py"]
  }])
}

resource "aws_ecs_service" "workers_py" {
  name            = "workers-py"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.workers_py.arn
  desired_count   = var.workers_py.desired
  launch_type     = "FARGATE"
  network_configuration {
    subnets         = module.vpc.private_subnets
    security_groups = [aws_security_group.tasks.id]
  }
  service_connect_configuration {
    enabled   = true
    namespace = aws_service_discovery_http_namespace.main.arn
    service {
      port_name = "workers"
      client_alias {
        port     = 4100
        dns_name = "workers.${local.ns}"
      }
    }
  }
}

# ── KrakenD gateway (public entry behind the ALB) ────────────────────
resource "aws_ecs_task_definition" "krakend" {
  family                   = "${local.name}-krakend"
  requires_compatibilities = ["FARGATE"]
  network_mode             = "awsvpc"
  cpu                      = var.krakend.cpu
  memory                   = var.krakend.memory
  execution_role_arn       = aws_iam_role.execution.arn
  runtime_platform {
    operating_system_family = "LINUX"
    cpu_architecture        = "ARM64"
  }
  container_definitions = jsonencode([{
    name         = "krakend"
    image        = local.image["krakend"]
    essential    = true
    portMappings = [{ name = "gateway", containerPort = 8080, protocol = "tcp" }]
    environment = [
      { name = "FC_ENABLE", value = "1" },
      { name = "ORIGIN_URL", value = local.api_origin },
    ]
    secrets          = [{ name = "GATEWAY_SECRET", valueFrom = "${aws_secretsmanager_secret.app.arn}:GATEWAY_SECRET::" }]
    logConfiguration = local.log["krakend"]
  }])
}

resource "aws_ecs_service" "krakend" {
  name            = "krakend"
  cluster         = aws_ecs_cluster.main.id
  task_definition = aws_ecs_task_definition.krakend.arn
  desired_count   = var.krakend.desired
  launch_type     = "FARGATE"
  network_configuration {
    subnets         = module.vpc.private_subnets
    security_groups = [aws_security_group.tasks.id]
  }
  load_balancer {
    target_group_arn = aws_lb_target_group.krakend.arn
    container_name   = "krakend"
    container_port   = 8080
  }
  service_connect_configuration {
    enabled   = true
    namespace = aws_service_discovery_http_namespace.main.arn
  }
  deployment_circuit_breaker {
    enable   = true
    rollback = true
  }
  depends_on = [aws_lb_listener.https]
}
