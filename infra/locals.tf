locals {
  common_tags = {
    Project     = var.project_name
    Environment = var.environment
    ManagedBy   = "terraform"
  }

  name_prefix = "${var.project_name}-${var.environment}"

  # CloudWatch namespace both apps write their EMF metrics to; each environment has its own account, so the name is unique there
  metrics_namespace = local.name_prefix

  # Central ECR (shared-services account, repos created by the org repo — env-agnostic names)
  ecr_registry                = "${var.central_ecr_account_id}.dkr.ecr.${var.aws_region}.amazonaws.com"
  ecr_backend_repository_url  = "${local.ecr_registry}/${var.project_name}-backend"
  ecr_frontend_repository_url = "${local.ecr_registry}/${var.project_name}-frontend"
  ecr_backend_repository_arn  = "arn:aws:ecr:${var.aws_region}:${var.central_ecr_account_id}:repository/${var.project_name}-backend"
  ecr_frontend_repository_arn = "arn:aws:ecr:${var.aws_region}:${var.central_ecr_account_id}:repository/${var.project_name}-frontend"

  # Prod lives directly under the apex; dev under the org-delegated dev.<root> zone
  domain_name = var.environment == "prod" ? "${var.project_name}.${var.root_domain}" : "${var.project_name}.${var.environment}.${var.root_domain}"

  # Prod resolves the apex zone cross-account (aws.dns); dev's env zone lives in the dev account itself
  dns_zone_id = var.environment == "prod" ? data.aws_route53_zone.main[0].zone_id : data.aws_route53_zone.env[0].zone_id

  # App origins
  frontend_url      = "https://${local.domain_name}"
  dev_localhost_url = "http://localhost:3000"

  # S3 bucket names
  s3_uploads_bucket_name       = "${local.name_prefix}-uploads"
  s3_logs_bucket_name          = "${local.name_prefix}-logs"
  s3_static_assets_bucket_name = "${local.name_prefix}-static-assets"
  s3_maintenance_bucket_name   = "${local.name_prefix}-maintenance"

  # CloudFront distribution ARN
  cloudfront_distribution_arn = module.cloudfront.distribution_arn

  # Lambda functions the app-deploy role updates and publishes
  app_lambda_function_arns = [module.backend.function_arn, module.frontend.function_arn]

  # OIDC subjects the GitHub roles trust
  github_repo_ref = "repo:${var.github_org}@${var.github_org_id}/${var.project_name}@${var.github_repo_id}"
  # Only jobs in the environment's GitHub environment; the PR preview jobs run in dev-preview, so they get a different claim.
  github_deploy_subject = "${local.github_repo_ref}:environment:${var.environment}"

  # The backend p99 duration alarm is derived from it
  backend_timeout_seconds = 30

  # Maintenance switch
  provisioned_concurrent_executions = var.maintenance_mode ? 0 : local.env.provisioned_concurrent_executions

  # Per-environment hardening config
  env_config = {
    dev = {
      log_retention_days                = 7
      backend_log_retention_days        = 7
      reserved_concurrent_executions    = -1
      provisioned_concurrent_executions = 0
      deployment_config_name            = "CodeDeployDefault.LambdaAllAtOnce"
      alarms_gate_deployments           = false
      cognito_deletion_protection       = "INACTIVE"
      s3_logs_expiration_days           = 7
      telemetry_budget_usd              = 8
      sentry_traces_sample_rate         = 1
    }
    prod = {
      log_retention_days                = 30
      backend_log_retention_days        = 365 # access-change lines kept a year (owner decision, #181); the frontend keeps log_retention_days
      reserved_concurrent_executions    = 10
      provisioned_concurrent_executions = 2
      deployment_config_name            = "CodeDeployDefault.LambdaCanary10Percent5Minutes"
      alarms_gate_deployments           = true
      cognito_deletion_protection       = "ACTIVE"
      s3_logs_expiration_days           = 90
      telemetry_budget_usd              = 17
      sentry_traces_sample_rate         = 1
    }
  }

  env = local.env_config[var.environment]

  # Neon settings that are the same in every environment
  neon_region_id                 = "aws-ap-southeast-1"
  neon_history_retention_seconds = 21600
  database_name                  = "folio"
  database_owner                 = "folio_owner"
}
