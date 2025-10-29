Get-Job | ? { $_.Command -match "port-forward svc/ingress-nginx-controller 18080:80 18443:443" } |
  % { Stop-Job $_; Remove-Job $_ }
Write-Host "Port-forward detenido."
