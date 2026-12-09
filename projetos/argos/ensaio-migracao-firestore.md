Base: argos

# Ensaio de migração no Firestore — Argos

- `<back>` = `argos-back`, `<projeto Api>` = `Argos.Api`, `<exe>` = `Argos.Api.exe`, `<projeto Armazenamento>` = `Argos.Armazenamento`
  (namespace `Argos.Armazenamento`), `<branch em produção>` = `main`, `<porta API>` = 5190.
- **Coleções**: espaço antigo `dados`; Empresa padrão `empresas/padrao/dados` (passo `0047-empresa-padrao`). Para migrações dentro
  de uma empresa, origem e destino são a mesma coleção da empresa e a conferência compara com as cópias `MigracaoCopia_`.
- **API atendendo**: com a mudança para a Empresa padrão pendente, a API abre a porta na hora e responde 503 em `/api` até terminar;
  considere pronta quando `POST /api/auth/login` com `{}` deixar de responder 503 (responde 401).
- **Conferir no fim**: no Painel de teste (`painel-teste.json` da `api-teste`; no emulador limpo, troque a senha inicial antes),
  `GET /api/painel/instalacao/migracao` sem pendentes e com `espacoAntigo.concluidaEm`, e `POST /api/painel/instalacao/integridade`
  sem problemas (só o órfão do cache sintético).
- **Diferença esperada hoje**: `AppPerfis` convertido pelo `0048` (permissões do Uso do Firestore saem dos perfis), original em
  `MigracaoCopia_AppPerfis.2` na Empresa padrão.
