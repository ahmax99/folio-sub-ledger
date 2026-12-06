locals {
  # Error and throttle alarms on each alias; CodeDeploy rolls a canary back on these.
  alarms = {
    backend-errors = {
      function_name = var.backend_function_name
      alias_name    = var.backend_alias_name
      metric_name   = "Errors"
    }
    backend-throttles = {
      function_name = var.backend_function_name
      alias_name    = var.backend_alias_name
      metric_name   = "Throttles"
    }
    frontend-errors = {
      function_name = var.frontend_function_name
      alias_name    = var.frontend_alias_name
      metric_name   = "Errors"
    }
    frontend-throttles = {
      function_name = var.frontend_function_name
      alias_name    = var.frontend_alias_name
      metric_name   = "Throttles"
    }
  }

  backend_p99_threshold_ms = var.backend_timeout_seconds * 1000 * 0.8

  # Order fixes the series order in every widget.
  apps = {
    api = { function_name = var.backend_function_name, alias_name = var.backend_alias_name }
    bff = { function_name = var.frontend_function_name, alias_name = var.frontend_alias_name }
  }

  # One line of a metric widget on the app namespace: the two billed dimensions, a statistic and a legend label.
  app_series = {
    for key, metric in {
      requests  = { name = "http.server.request.duration", stat = "SampleCount", label = "requests" }
      errors    = { name = "http.server.request.errors", stat = "Sum", label = "errors" }
      latency   = { name = "http.server.request.duration", stat = "p95", label = "p95 ms" }
      coldstart = { name = "faas.coldstart", stat = "Average", label = "cold-start rate" }
      init      = { name = "faas.init_duration", stat = "p95", label = "init p95 ms" }
      } : key => [
      for app in keys(local.apps) : [
        var.metrics_namespace, metric.name,
        "service", app, "environment", var.environment,
        { stat = metric.stat, label = "${app} ${metric.label}" }
      ]
    ]
  }

  # One line of an AWS/Lambda widget for the alias each app serves traffic on.
  lambda_series = {
    for key, metric in {
      invocations = { name = "Invocations", stat = "Sum" }
      errors      = { name = "Errors", stat = "Sum" }
      throttles   = { name = "Throttles", stat = "Sum" }
      duration    = { name = "Duration", stat = "p95" }
      } : key => [
      for app, target in local.apps : [
        "AWS/Lambda", metric.name,
        "FunctionName", target.function_name,
        "Resource", "${target.function_name}:${target.alias_name}",
        { stat = metric.stat, label = "${app} ${lower(metric.name)}" }
      ]
    ]
  }

  # Widgets are 8 wide, three to a row.
  metric_widgets = [
    { title = "Requests per 5 min", metrics = local.app_series.requests },
    { title = "Errors per 5 min (status 500 and above)", metrics = local.app_series.errors },
    { title = "Request latency p95 (ms)", metrics = local.app_series.latency },
    { title = "Cold-start rate", metrics = local.app_series.coldstart },
    { title = "Init duration p95 (ms, cold requests only)", metrics = local.app_series.init },
    {
      title = "Database operation p95 (ms)"
      metrics = [[
        var.metrics_namespace, "db.client.operation.duration",
        "service", "api", "environment", var.environment,
        { stat = "p95", label = "api database p95 ms" }
      ]]
    },
    {
      title = "BFF to API call p95 (ms)"
      metrics = [[
        var.metrics_namespace, "http.client.request.duration",
        "service", "bff", "environment", var.environment,
        { stat = "p95", label = "bff backend call p95 ms" }
      ]]
    },
    {
      title   = "Lambda invocations, errors and throttles (alias)"
      metrics = concat(local.lambda_series.invocations, local.lambda_series.errors, local.lambda_series.throttles)
    },
    { title = "Lambda duration p95 (ms, alias)", metrics = local.lambda_series.duration },
  ]

  # Per-route detail is a property of each log line, so it is read with Logs Insights, never from a metric dimension.
  route_stats = "count() as requests, pct(durationMs, 50) as p50, pct(durationMs, 95) as p95, pct(durationMs, 99) as p99, sum(`http.server.request.errors`) as errors by `http.route` | sort requests desc"

  log_widgets = [
    {
      title = "API per route"
      query = "SOURCE '/aws/lambda/${var.backend_function_name}' | filter ispresent(`http.route`) | stats ${local.route_stats}"
    },
    {
      title = "BFF per route"
      query = "SOURCE '/aws/lambda/${var.frontend_function_name}' | filter ispresent(`http.route`) | stats ${local.route_stats}"
    },
    {
      title = "BFF to API per target and status"
      query = "SOURCE '/aws/lambda/${var.frontend_function_name}' | filter ispresent(`url.template`) | stats count() as calls, pct(durationMs, 50) as p50, pct(durationMs, 95) as p95, pct(durationMs, 99) as p99 by `url.template`, `http.response.status_code` | sort calls desc"
    },
    {
      title = "Database per model and operation"
      query = "SOURCE '/aws/lambda/${var.backend_function_name}' | filter ispresent(`db.operation.name`) | stats count() as operations, pct(durationMs, 50) as p50, pct(durationMs, 95) as p95 by `db.collection.name`, `db.operation.name` | sort p95 desc"
    },
  ]

  dashboard = {
    start = "-PT3H"
    widgets = concat(
      [
        for index, widget in local.metric_widgets : {
          type   = "metric"
          x      = (index % 3) * 8
          y      = floor(index / 3) * 6
          width  = 8
          height = 6
          properties = {
            title   = widget.title
            region  = var.aws_region
            view    = "timeSeries"
            stacked = false
            period  = 300
            metrics = widget.metrics
          }
        }
      ],
      [
        for index, widget in local.log_widgets : {
          type   = "log"
          x      = (index % 2) * 12
          y      = 18 + floor(index / 2) * 8
          width  = 12
          height = 8
          properties = {
            title  = widget.title
            region = var.aws_region
            view   = "table"
            query  = widget.query
          }
        }
      ]
    )
  }
}
