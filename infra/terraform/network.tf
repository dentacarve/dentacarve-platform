# VPC: public subnets (ALB, NAT) + private subnets (ECS tasks, RDS).
module "vpc" {
  source  = "terraform-aws-modules/vpc/aws"
  version = "~> 5.13"

  name               = local.name
  cidr               = var.vpc_cidr
  azs                = local.azs
  public_subnets     = [for i, _ in local.azs : cidrsubnet(var.vpc_cidr, 8, i)]
  private_subnets    = [for i, _ in local.azs : cidrsubnet(var.vpc_cidr, 8, i + 10)]
  enable_nat_gateway = true
  # One NAT keeps staging cheap; production may want one per AZ.
  single_nat_gateway   = var.environment != "production"
  enable_dns_hostnames = true
}

# S3 gateway endpoint: case-file traffic from tasks to S3 skips the NAT (no NAT data charges).
resource "aws_vpc_endpoint" "s3" {
  vpc_id            = module.vpc.vpc_id
  service_name      = "com.amazonaws.${var.region}.s3"
  vpc_endpoint_type = "Gateway"
  route_table_ids   = module.vpc.private_route_table_ids
}

resource "aws_security_group" "alb" {
  name        = "${local.name}-alb"
  description = "Public HTTPS to the gateway"
  vpc_id      = module.vpc.vpc_id
  ingress {
    from_port   = 443
    to_port     = 443
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  ingress {
    from_port   = 80
    to_port     = 80
    protocol    = "tcp"
    cidr_blocks = ["0.0.0.0/0"]
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# All ECS tasks share one SG; only the ALB reaches KrakenD, only tasks reach each other.
resource "aws_security_group" "tasks" {
  name        = "${local.name}-tasks"
  description = "ECS tasks (krakend, api, worker, workers-py)"
  vpc_id      = module.vpc.vpc_id
  ingress {
    description     = "ALB to KrakenD"
    from_port       = 8080
    to_port         = 8080
    protocol        = "tcp"
    security_groups = [aws_security_group.alb.id]
  }
  ingress {
    description = "Task to task (Service Connect)"
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    self        = true
  }
  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

resource "aws_security_group" "db" {
  name        = "${local.name}-db"
  description = "Postgres from ECS tasks only"
  vpc_id      = module.vpc.vpc_id
  ingress {
    from_port       = 5432
    to_port         = 5432
    protocol        = "tcp"
    security_groups = [aws_security_group.tasks.id]
  }
}
