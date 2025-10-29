Start-Job { kubectl -n ingress-nginx port-forward svc/ingress-nginx-controller 18080:80 18443:443 }
Write-Host "Ingress publicado en http://127.0.0.1.nip.io:18080/"
