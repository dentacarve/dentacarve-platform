# One Secrets Manager secret (JSON) holds every app secret. Terraform creates
# the container only — values are put out of band so they never land in state:
#   aws secretsmanager put-secret-value --secret-id <arn> --secret-string file://app-secrets.json
# Keys: see local.secret_keys. DATABASE_URL uses a dedicated app role
# (dentaforge_app), not the RDS master user, whose password RDS rotates.
resource "aws_secretsmanager_secret" "app" {
  name                    = "${local.name}/app"
  description             = "DentaCarve API secrets (JSON). Values set outside Terraform."
  recovery_window_in_days = var.environment == "production" ? 30 : 7
}

locals {
  secret_keys = [
    "DATABASE_URL",
    "JWT_ACCESS_SECRET",
    "JWT_REFRESH_SECRET",
    "CRON_SECRET",
    "DATA_ENCRYPTION_KEYS",
    "BLIND_INDEX_KEY",
    "FILE_URL_SECRET",
    "GATEWAY_SECRET",
    "WORKER_SHARED_SECRET",
    "RAZORPAY_KEY_ID",
    "RAZORPAY_KEY_SECRET",
    "RAZORPAY_WEBHOOK_SECRET",
    "MSG91_AUTH_KEY",
    "MSG91_OTP_TEMPLATE_ID",
    "FIREBASE_SERVICE_ACCOUNT_JSON",
    "EXPO_OTA_PRIVATE_KEY",
  ]
  api_secrets = [for k in local.secret_keys : {
    name      = k
    valueFrom = "${aws_secretsmanager_secret.app.arn}:${k}::"
  }]
}
