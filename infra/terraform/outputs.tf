output "alb_dns_name" {
  description = "Point api.<domain> here at cut-over (CNAME, or Cloudflare origin = this)."
  value       = aws_lb.main.dns_name
}

output "ecr_repositories" {
  value = { for k, r in aws_ecr_repository.repo : k => r.repository_url }
}

output "files_bucket" {
  value = aws_s3_bucket.files.bucket
}

output "jobs_queue_url" {
  value = aws_sqs_queue.jobs.url
}

output "jobs_dlq_url" {
  value = aws_sqs_queue.jobs_dlq.url
}

output "db_endpoint" {
  value = aws_db_instance.main.address
}

output "db_master_secret_arn" {
  description = "RDS-managed master credentials (used once to create the dentacarve_app role)."
  value       = try(aws_db_instance.main.master_user_secret[0].secret_arn, null)
}

output "app_secret_arn" {
  value = aws_secretsmanager_secret.app.arn
}

output "ses_dkim_tokens" {
  description = "Add these three CNAMEs (<token>._domainkey.<domain> -> <token>.dkim.amazonses.com)."
  value       = aws_sesv2_email_identity.domain.dkim_signing_attributes[0].tokens
}
