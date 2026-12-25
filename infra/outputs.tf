output "elastic_ip" {
  description = "Static public IP for your GoDaddy A records and AWS PTR request"
  value       = aws_eip.rmail_eip.public_ip
}

output "s3_bucket" {
  description = "AWS S3 bucket for email blobs and attachments"
  value       = aws_s3_bucket.rmail_storage.bucket
}

output "godaddy_dns_records" {
  description = "Paste these records into GoDaddy DNS Management"
  value = <<-EOT
    A      mail                -> ${aws_eip.rmail_eip.public_ip}
    A      webmail             -> ${aws_eip.rmail_eip.public_ip}
    MX     @                   -> mail.${var.domain_name} (Priority 10)
    TXT    @                   -> v=spf1 mx a:mail.${var.domain_name} -all
    TXT    _dmarc              -> v=DMARC1; p=quarantine; rua=mailto:postmaster@${var.domain_name}
    TXT    default._domainkey  -> (copy DKIM record from Stalwart Admin UI after first boot)
  EOT
}
