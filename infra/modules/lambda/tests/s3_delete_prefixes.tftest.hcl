# Plan-only checks of the s3_delete_prefixes input; the AWS provider is mocked, so no credentials are needed.
mock_provider "aws" {
  mock_data "aws_iam_policy_document" {
    defaults = {
      json = "{\"Version\":\"2012-10-17\",\"Statement\":[]}"
    }
  }
}

variables {
  function_name                     = "test-backend"
  image_uri                         = "123456789012.dkr.ecr.ap-northeast-1.amazonaws.com/test:latest"
  ecr_repository_arn                = "arn:aws:ecr:ap-northeast-1:123456789012:repository/test"
  memory_size                       = 512
  timeout                           = 10
  log_retention_days                = 7
  reserved_concurrent_executions    = -1
  provisioned_concurrent_executions = 0
  s3_bucket_name                    = "test-uploads"
  s3_delete_prefixes                = ["account/"]
  secrets_arns                      = []
  cognito_user_pool_arn             = "arn:aws:cognito-idp:ap-northeast-1:123456789012:userpool/ap-northeast-1_test"
  cognito_actions                   = ["cognito-idp:AdminDeleteUser"]
  environment_variables             = {}
  enable_function_url               = false
  cors_allow_origins                = []
  cors_allow_methods                = []
  cors_allow_headers                = []
  cors_max_age                      = 0
  create_alias                      = false
  alias_name                        = "test"
  function_url_auth_type            = "AWS_IAM"
  tags                              = {}
}

run "grants_delete_under_each_prefix" {
  command = plan

  assert {
    condition     = strcontains(aws_iam_role_policy.s3_access[0].policy, "arn:aws:s3:::test-uploads/account/*")
    error_message = "The delete statement must cover <bucket>/account/*."
  }
}

run "no_prefixes_grants_no_delete" {
  command = plan

  variables {
    s3_delete_prefixes = []
  }

  assert {
    condition     = !strcontains(aws_iam_role_policy.s3_access[0].policy, "s3:DeleteObject")
    error_message = "An empty prefix list must grant no delete."
  }
}

run "rejects_prefixes_without_a_bucket" {
  command = plan

  variables {
    s3_bucket_name = null
  }

  expect_failures = [var.s3_delete_prefixes]
}

run "accepts_no_bucket_and_no_prefixes" {
  command = plan

  variables {
    s3_bucket_name     = null
    s3_delete_prefixes = []
  }
}

run "rejects_a_prefix_without_a_trailing_slash" {
  command = plan

  variables {
    s3_delete_prefixes = ["account"]
  }

  expect_failures = [var.s3_delete_prefixes]
}
