# DentaCarve on AWS — infrastructure skeleton (PREPARED, NOT APPLIED).
# No AWS account exists yet. Nothing here has been planned or applied.
# See docs/AWS-MIGRATION.md for the order of operations.
terraform {
  required_version = ">= 1.6"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.70"
    }
  }

  # Remote state: create the bucket + lock table once (bootstrap), then uncomment.
  # backend "s3" {
  #   bucket         = "<state-bucket>"
  #   key            = "dentacarve/<env>/terraform.tfstate"
  #   region         = "<region>"
  #   dynamodb_table = "<lock-table>"
  #   encrypt        = true
  # }
}

provider "aws" {
  region = var.region
  default_tags {
    tags = {
      Project     = "dentacarve"
      Environment = var.environment
      ManagedBy   = "terraform"
    }
  }
}

data "aws_caller_identity" "current" {}
data "aws_availability_zones" "available" { state = "available" }

locals {
  name       = "dentacarve-${var.environment}"
  account_id = data.aws_caller_identity.current.account_id
  azs        = slice(data.aws_availability_zones.available.names, 0, 2)
  ns         = "${local.name}.internal"
  api_origin = "http://api.${local.ns}:4000"
  worker_url = "http://workers.${local.ns}:4100"
}
