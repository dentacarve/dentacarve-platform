# Alarms -> SNS -> email. The in-house monitoring dashboard keeps working (it
# reads ErrorEvent / JobRun from Postgres); these cover the infrastructure.
resource "aws_sns_topic" "alarms" {
  name = "${local.name}-alarms"
}

resource "aws_sns_topic_subscription" "alarm_email" {
  topic_arn = aws_sns_topic.alarms.arn
  protocol  = "email"
  endpoint  = var.alarm_email
}

locals {
  alarms = {
    alb_5xx = {
      namespace = "AWS/ApplicationELB", metric = "HTTPCode_Target_5XX_Count", stat = "Sum",
      threshold = 20, period = 300, dim = "LoadBalancer", dim_value = aws_lb.main.arn_suffix,
      desc = "API 5xx responses through the gateway", lower = false
    }
    alb_latency = {
      namespace = "AWS/ApplicationELB", metric = "TargetResponseTime", stat = "p95",
      threshold = 2, period = 300, dim = "LoadBalancer", dim_value = aws_lb.main.arn_suffix,
      desc = "p95 latency above 2 s", lower = false
    }
    dlq_depth = {
      namespace = "AWS/SQS", metric = "ApproximateNumberOfMessagesVisible", stat = "Maximum",
      threshold = 0, period = 300, dim = "QueueName", dim_value = aws_sqs_queue.jobs_dlq.name,
      desc = "Jobs dead-lettered (check the DLQ)", lower = false
    }
    queue_age = {
      namespace = "AWS/SQS", metric = "ApproximateAgeOfOldestMessage", stat = "Maximum",
      threshold = 900, period = 300, dim = "QueueName", dim_value = aws_sqs_queue.jobs.name,
      desc = "Oldest job waiting > 15 min (worker down or overloaded)", lower = false
    }
    rds_cpu = {
      namespace = "AWS/RDS", metric = "CPUUtilization", stat = "Average",
      threshold = 80, period = 600, dim = "DBInstanceIdentifier", dim_value = aws_db_instance.main.identifier,
      desc = "Database CPU above 80%", lower = false
    }
    rds_storage = {
      namespace = "AWS/RDS", metric = "FreeStorageSpace", stat = "Minimum",
      threshold = 2147483648, period = 600, dim = "DBInstanceIdentifier", dim_value = aws_db_instance.main.identifier,
      desc = "Database free storage below 2 GiB", lower = true
    }
  }
}

resource "aws_cloudwatch_metric_alarm" "this" {
  for_each            = local.alarms
  alarm_name          = "${local.name}-${each.key}"
  alarm_description   = each.value.desc
  namespace           = each.value.namespace
  metric_name         = each.value.metric
  dimensions          = { (each.value.dim) = each.value.dim_value }
  statistic           = contains(["p95", "p99"], each.value.stat) ? null : each.value.stat
  extended_statistic  = contains(["p95", "p99"], each.value.stat) ? each.value.stat : null
  period              = each.value.period
  evaluation_periods  = 1
  threshold           = each.value.threshold
  comparison_operator = each.value.lower ? "LessThanThreshold" : "GreaterThanThreshold"
  treat_missing_data  = "notBreaching"
  alarm_actions       = [aws_sns_topic.alarms.arn]
  ok_actions          = [aws_sns_topic.alarms.arn]
}
