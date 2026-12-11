variable "REGISTRY" {
  default = "ghcr.io/jubstaaa/prosbase-v2"
}

variable "TAG" {
  default = "local"
}

variable "VITE_GA_MEASUREMENT_ID" {
  default = ""
}

variable "VITE_GLITCHTIP_DSN" {
  default = ""
}

variable "CACHE_WRITE" {
  default = "false"
}

group "default" {
  targets = ["migrate", "api", "worker", "web"]
}

target "image" {
  name       = item.name
  context    = "."
  dockerfile = item.dockerfile
  tags       = ["${REGISTRY}/${item.name}:${TAG}"]
  args       = item.name == "web" ? { VITE_GA_MEASUREMENT_ID = VITE_GA_MEASUREMENT_ID, VITE_GLITCHTIP_DSN = VITE_GLITCHTIP_DSN } : {}
  cache-from = ["type=gha,scope=${item.name}"]
  cache-to   = CACHE_WRITE == "true" ? ["type=gha,mode=max,scope=${item.name}"] : []
  matrix = {
    item = [
      { name = "migrate", dockerfile = "packages/db/Dockerfile" },
      { name = "api", dockerfile = "apps/api/Dockerfile" },
      { name = "worker", dockerfile = "apps/worker/Dockerfile" },
      { name = "web", dockerfile = "apps/web/Dockerfile" },
    ]
  }
}
