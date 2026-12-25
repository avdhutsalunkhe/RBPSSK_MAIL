terraform {
  required_version = ">= 1.5.0"
  required_providers {
    aws = {
      source  = "hashicorp/aws"
      version = "~> 5.0"
    }
    random = {
      source  = "hashicorp/random"
      version = "~> 3.6"
    }
  }
}

provider "aws" {
  region = var.aws_region
}

resource "random_id" "suffix" {
  byte_length = 4
}

# 1. AWS S3 Bucket for unlimited email blob & attachment storage
resource "aws_s3_bucket" "rmail_storage" {
  bucket = "rmail-storage-${replace(var.domain_name, ".", "-")}-${random_id.suffix.hex}"
}

resource "aws_s3_bucket_server_side_encryption_configuration" "rmail_sse" {
  bucket = aws_s3_bucket.rmail_storage.id
  rule {
    apply_server_side_encryption_by_default {
      sse_algorithm = "AES256"
    }
  }
}

resource "aws_s3_bucket_public_access_block" "rmail_block_public" {
  bucket                  = aws_s3_bucket.rmail_storage.id
  block_public_acls       = true
  block_public_policy     = true
  ignore_public_acls      = true
  restrict_public_buckets = true
}

# 2. IAM Role so EC2 accesses S3 securely without hardcoded AWS keys
resource "aws_iam_role" "rmail_ec2_role" {
  name = "rmail-ec2-s3-role-${random_id.suffix.hex}"
  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Action    = "sts:AssumeRole"
      Effect    = "Allow"
      Principal = { Service = "ec2.amazonaws.com" }
    }]
  })
}

resource "aws_iam_role_policy" "rmail_s3_policy" {
  name = "rmail-s3-access"
  role = aws_iam_role.rmail_ec2_role.id
  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect   = "Allow"
      Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject", "s3:ListBucket"]
      Resource = [aws_s3_bucket.rmail_storage.arn, "${aws_s3_bucket.rmail_storage.arn}/*"]
    }]
  })
}

resource "aws_iam_instance_profile" "rmail_profile" {
  name = "rmail-ec2-profile-${random_id.suffix.hex}"
  role = aws_iam_role.rmail_ec2_role.name
}

# 3. Security Group for Mail + Webmail
resource "aws_security_group" "rmail_sg" {
  name        = "rmail-sg-${random_id.suffix.hex}"
  description = "Allow SMTP, SMTPS, Submission, IMAPS, HTTP, HTTPS, and SSH"

  ingress {
    from_port   = 22
    to_port     = 22
    protocol    = "tcp"
    cidr_blocks = [var.ssh_cidr]
  }

  dynamic "ingress" {
    for_each = [25, 80, 443, 465, 587, 993, 4190]
    content {
      from_port   = ingress.value
      to_port     = ingress.value
      protocol    = "tcp"
      cidr_blocks = ["0.0.0.0/0"]
    }
  }

  egress {
    from_port   = 0
    to_port     = 0
    protocol    = "-1"
    cidr_blocks = ["0.0.0.0/0"]
  }
}

# 4. Ubuntu 24.04 LTS AMI
data "aws_ami" "ubuntu" {
  most_recent = true
  owners      = ["099720109477"] # Canonical
  filter {
    name   = "name"
    values = ["ubuntu/images/hvm-ssd-gp3/ubuntu-noble-24.04-amd64-server-*"]
  }
}

# 5. EC2 Instance + Elastic IP (required for Reverse DNS / PTR)
resource "aws_instance" "rmail_server" {
  ami                    = data.aws_ami.ubuntu.id
  instance_type          = var.instance_type
  key_name               = var.key_pair_name
  vpc_security_group_ids = [aws_security_group.rmail_sg.id]
  iam_instance_profile   = aws_iam_instance_profile.rmail_profile.name
  user_data              = file("${path.module}/user_data.sh")

  root_block_device {
    volume_size = 20
    volume_type = "gp3"
  }

  tags = {
    Name = "rmail-${var.domain_name}"
  }
}

resource "aws_eip" "rmail_eip" {
  instance = aws_instance.rmail_server.id
  domain   = "vpc"
}
