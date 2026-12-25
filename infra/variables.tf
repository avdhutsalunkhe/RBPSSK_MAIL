variable "aws_region" {
  description = "AWS region to deploy RMAIL"
  type        = string
  default     = "us-east-1"
}

variable "domain_name" {
  description = "Your GoDaddy domain name (e.g., example.com)"
  type        = string
}

variable "instance_type" {
  description = "EC2 instance type (t3.small recommended for Stalwart + Next.js)"
  type        = string
  default     = "t3.small"
}

variable "key_pair_name" {
  description = "Existing AWS EC2 Key Pair name for SSH access"
  type        = string
}

variable "ssh_cidr" {
  description = "CIDR allowed for SSH (restrict to your IP/32 in production)"
  type        = string
  default     = "0.0.0.0/0"
}
