variable "name_prefix" {
  description = "Resource name prefix (<project>-<environment>) for the alarm, dashboard and budget names"
  type        = string
}

variable "backend_function_name" {
  description = "Backend Lambda function name to alarm on and chart (its log group holds the API's EMF lines)"
  type        = string
}

variable "backend_alias_name" {
  description = "Backend Lambda alias name (the alias CodeDeploy shifts traffic on)"
  type        = string
}

variable "frontend_function_name" {
  description = "Frontend Lambda function name to alarm on and chart (its log group holds the BFF's EMF lines)"
  type        = string
}

variable "frontend_alias_name" {
  description = "Frontend Lambda alias name (the alias CodeDeploy shifts traffic on)"
  type        = string
}

variable "backend_timeout_seconds" {
  description = "Backend Lambda timeout; the p99 duration alarm fires above 80% of it"
  type        = number
}

variable "cloudfront_distribution_id" {
  description = "CloudFront distribution to alarm on for 5xx error rate"
  type        = string
}

variable "cloudfront_5xx_rate_threshold" {
  description = "CloudFront 5xx error rate, in percent of requests, above which the alarm fires"
  type        = number

  validation {
    condition     = var.cloudfront_5xx_rate_threshold > 0 && var.cloudfront_5xx_rate_threshold <= 100
    error_message = "cloudfront_5xx_rate_threshold is a percentage between 0 and 100."
  }
}

variable "alarm_email" {
  description = "Operator email subscribed to every alarm topic; AWS sends it a confirmation link after the first apply"
  type        = string
}

variable "tags" {
  description = "Tags to apply to resources"
  type        = map(string)
}

variable "metrics_namespace" {
  description = "CloudWatch namespace the apps write their EMF metrics to (the apps' METRICS_NAMESPACE)"
  type        = string
}

variable "environment" {
  description = "Environment name; the value of the environment dimension on every app metric"
  type        = string
}

variable "aws_region" {
  description = "AWS region the dashboard widgets read from"
  type        = string
}

variable "budget_limit_usd" {
  description = "Monthly CloudWatch spend ceiling for this account, in USD"
  type        = number

  validation {
    condition     = var.budget_limit_usd > 0
    error_message = "budget_limit_usd must be greater than 0."
  }
}

variable "budget_notification_email" {
  description = "Address that receives the budget notifications"
  type        = string
}
