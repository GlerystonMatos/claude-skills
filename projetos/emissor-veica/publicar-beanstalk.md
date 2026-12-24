# Publicar no Elastic Beanstalk — emissor-veica

Configuração lida pela skill global `publicar-beanstalk`. Vale para a `Documentos.Api`; a `Emissor.Api` é publicada pelo pipeline
(push em `hom` ou `main`), nunca por aqui.

- Perfil `glerystonmatos`, região `us-east-1`, aplicação `Veica`, projeto `Documentos.Api/Documentos.Api.csproj`.

| | Homologação | Produção |
|---|---|---|
| Ambiente | `Documentos-api-hom` | `Documentos-api` |
| `--ref` | `origin/hom` | `origin/main` |
| `--exige` | `appsettings.json="Name": "DocumentosHom",` e `appsettings.json="LogGroup": "/log/veica/documentos-api-hom",` | `appsettings.json="Name": "Documentos",` e `appsettings.json="LogGroup": "/log/veica/documentos-api",` |
| Máquinas | 1 (fica fora do ar por cerca de 1 minuto) | 2, uma por vez |

- Saúde: `https://<CNAME do ambiente>/HealthCheck/Check` (só GET); o CNAME vem do `aws elasticbeanstalk describe-environments`.
- `--env "ConnectionStrings__DefaultConnection=Host=127.0.0.1;Port=1;Database=x;Username=x;Password=x"`: a subida local não usa banco.
- Tudo em `wwwroot` fica público. Certificado (`.pfx`) e log nunca podem ir no pacote.
