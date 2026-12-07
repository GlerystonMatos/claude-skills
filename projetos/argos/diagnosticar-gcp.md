# Diagnosticar parada no GCP — Argos

- Projeto no GCP: nome `Argos` (o ID sai de `gcloud projects list --filter="name=Argos"`).
- Região: `us-central1`.
- Serviços: `argos-back` (saúde em `/health`) e `argos-front` (saúde em `/`).
- Finops: projeto de nome `Argos FinOps`, função `billing-killswitch` (montagem antiga de `<projetos>/gcp-finops/legado/argos-finops`;
  o orçamento dela não é gerenciado por Terraform, então muda pelo `gcloud billing budgets update`). Quando o projeto passar para o
  `gcp-finops` central, o orçamento vira `killswitch-<id>` e o valor fica em `projetos_protegidos` do Terraform de lá.
- Roteiros de referência: `argos-infra/atualizar.md` (seção "Religar depois do killswitch") e `<projetos>/gcp-finops/atualizar.md`.
