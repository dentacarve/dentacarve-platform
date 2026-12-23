variable "region" {
  description = "AWS region (e.g. ap-south-1 for India-first; pick one with SES)."
  type        = string
}

variable "environment" {
  description = "staging | production"
  type        = string
  validation {
    condition     = contains(["staging", "production"], var.environment)
    error_message = "environment must be staging or production."
  }
}

variable "domain" {
  description = "Apex domain, e.g. dentacarve.com. api.<domain> points at the ALB at cut-over."
  type        = string
}

variable "acm_certificate_arn" {
  description = "ACM certificate for api.<domain> in var.region (issued + DNS-validated beforehand)."
  type        = string
}

variable "image_tag" {
  description = "Container image tag (git SHA) pushed to the ECR repositories."
  type        = string
  default     = "latest"
}

variable "vpc_cidr" {
  type    = string
  default = "10.40.0.0/16"
}

# ── Sizing (Fargate CPU units / MiB) ─────────────────────────────────
variable "api" {
  type = object({ cpu = number, memory = number, desired = number, min = number, max = number })
  default = { cpu = 512, memory = 1024, desired = 2, min = 2, max = 6 }
}

variable "worker" {
  type    = object({ cpu = number, memory = number, desired = number })
  default = { cpu = 512, memory = 1024, desired = 1 }
}

variable "workers_py" {
  description = "Python mesh/DICOM workers: memory-heavy (full-arch meshes, CBCT)."
  type        = object({ cpu = number, memory = number, desired = number })
  default     = { cpu = 2048, memory = 8192, desired = 1 }
}

variable "krakend" {
  type    = object({ cpu = number, memory = number, desired = number })
  default = { cpu = 256, memory = 512, desired = 2 }
}

# ── Data ─────────────────────────────────────────────────────────────
variable "db_instance_class" {
  type    = string
  default = "db.t4g.small"
}

variable "db_allocated_storage_gb" {
  type    = number
  default = 20
}

variable "db_multi_az" {
  description = "true for production (standby in a second AZ)."
  type        = bool
  default     = false
}

variable "db_backup_retention_days" {
  type    = number
  default = 14
}

variable "cors_origins" {
  description = "Browser origins allowed to call the API and to PUT presigned parts to S3."
  type        = list(string)
}

variable "email_from" {
  description = "From address on a domain verified in SES, e.g. DentaCarve <no-reply@dentacarve.com>."
  type        = string
}

variable "alarm_email" {
  description = "Where CloudWatch alarms are sent (SNS email subscription; confirm the email once)."
  type        = string
}

variable "log_retention_days" {
  type    = number
  default = 30
}
