---
name: diagnosticar-gcp
description: Descobre por que uma aplicação no Cloud Run do GCP parou (projeto no padrão do argos-infra, protegido pelo killswitch do gcp-finops) — confere login e conta ativa, estado do projeto, billing ligado ou desligado, quem desligou e quando (logs do killswitch e auditoria), orçamento e gasto do mês, condições e revisões dos serviços, logs de erro, último build e o /health de cada serviço — e entrega a linha do tempo com a causa e as opções. Só leitura: religar billing, mudar orçamento ou redeployar só com pedido explícito. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/diagnosticar-gcp.md). Use quando o usuário disser "o Argos parou", "os serviços do Cloud Run estão fora", "verifique na GCP por que está parado", "o back caiu" ou chamar /diagnosticar-gcp.
argument-hint: "[nome do projeto no GCP]"
---

# Diagnosticar parada no GCP

`<projetos>` = pasta dos projetos desta máquina: o conteúdo de `.pasta-projetos` na raiz do `claude-skills`
(`git -C "<pasta desta skill>" rev-parse --show-toplevel`), ou `C:\Projetos` se o arquivo não existir.

**Só leitura.** Nada de `gcloud ... update/link/deploy/delete`, `terraform apply` nem push na branch `deploy` sem pedido explícito do
usuário nesta conversa. Os IDs (projeto, conta de faturamento, orçamento) são descobertos na hora e **nunca** gravados no `claude-skills`
(repositório público).

## 0. Configuração e login
1. Na raiz do projeto, rode `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" diagnosticar-gcp`.
   A configuração diz o nome do projeto no GCP, a região, os serviços com o caminho de saúde e o projeto do finops. Sem configuração,
   pergunte esses dados e proponha gravá-los em `projetos/<repo>/diagnosticar-gcp.md` (só nomes, nunca IDs).
2. `gcloud auth list`: sem conta ativa, peça ao usuário `gcloud auth login` (no Claude Code, `! gcloud auth login` no prompt) e pare.
   Mais de uma conta → confira se a ativa enxerga o projeto (`gcloud projects list`); se não, pergunte qual usar.
3. Descubra o ID: `gcloud projects list --filter="name=<nome>" --format="value(projectId,projectNumber,lifecycleState)"`, e o do finops
   do mesmo jeito.

Rode as checagens independentes em paralelo e **sem esperas longas**: nada de laço de minutos aguardando o serviço voltar; um teste,
o diagnóstico, e no máximo um novo teste rápido no fim.

## 1. Checagens
| O que | Comando (Bash; no PowerShell os filtros do `gcloud logging read` com aspas quebram) |
|---|---|
| Projeto ativo | `lifecycleState` acima: `DELETE_REQUESTED` → excluído (recuperável com `gcloud projects undelete` por 30 dias) |
| Billing | `gcloud billing projects describe <id>` → `billingEnabled` e a conta |
| Quem mexeu no billing | `gcloud logging read 'logName:cloudaudit.googleapis.com AND protoPayload.methodName:Billing' --project=<id> --freshness=7d --format="value(timestamp,protoPayload.authenticationInfo.principalEmail,protoPayload.methodName)"` (`DisableResourceBilling` pela SA `billing-killswitch@…` = killswitch; `AssignResourceToBillingAccount` = religado) |
| Killswitch | `gcloud functions list --project=<finops>` e `gcloud functions logs read <função> --gen2 --region=<região> --project=<finops> --limit=20` (linhas "Gasto X acima do orçamento Y" e "dentro do orçamento") |
| Orçamento | `gcloud billing budgets list --billing-account=<conta> --billing-project=<finops> --format="yaml(name,displayName,amount,budgetFilter.projects)"` — o `--billing-project` evita o erro `USER_PROJECT_DENIED` quando o projeto de cota padrão do gcloud é de outra conta. Ache o orçamento pelo número do projeto em `budgetFilter.projects` |
| Serviços | `gcloud run services list --region=<região> --project=<id>` e, por serviço, `gcloud run services describe <serviço> --region=<região> --project=<id> --format="yaml(status.conditions,status.traffic,spec.template.metadata.annotations)"` |
| Saúde | requisição a `<url do serviço><caminho de saúde>`; no 503 guarde o cabeçalho `Server` (`Google Frontend` sem log no container = o Cloud Run barrou antes de chegar à aplicação) |
| Logs | `gcloud logging read 'resource.type=cloud_run_revision AND severity>=WARNING' --project=<id> --freshness=1d --limit=30 --format="value(timestamp,resource.labels.service_name,httpRequest.status,textPayload,jsonPayload.message)"` — use `value(...)`: em `table(...)` o `textPayload` sai letra por letra |
| Build | `gcloud builds list --region=<região> --project=<id> --limit=5` (sem `--region` vem vazio: o trigger é regional) e `gcloud builds log <id> --region=<região> --project=<id>` se o último falhou |

## 2. Leitura das causas
- **Killswitch**: billing `false` + `DisableResourceBilling` pela SA do killswitch. O gasto do mês só zera no dia 1º; se o orçamento
  for menor que o gasto atual, religar o billing não basta: na próxima notificação (cerca de 20 minutos) a função desliga de novo.
  Opções: subir o orçamento (pelo Terraform do `gcp-finops` quando ele gerencia o orçamento; senão
  `gcloud billing budgets update <name> --budget-amount=<valor><moeda> --billing-project=<finops>`) e religar
  (`gcloud billing projects link <id> --billing-account=<conta>`), ou esperar o mês virar. A origem do gasto só aparece no console
  (Faturamento → Relatórios).
- **Logo depois de religar**: por até ~40 minutos os serviços alternam entre 200 e 503 do `Google Frontend`, sem log no container, e a
  aplicação pode registrar "billing is disabled for this project" ao chamar o Firestore. É propagação; com o billing `true`, as APIs
  ativas e nenhum novo `DisableResourceBilling`, não há o que corrigir. Diga isso e não fique testando em laço.
- **Revisão com falha**: condição `Ready` falsa ou erro de inicialização nos logs → mostre a mensagem e o build/revisão anterior
  (`gcloud run revisions list`); voltar o tráfego é ação, só com pedido.
- **Build falhou**: serviços no ar com a revisão antiga; mostre o passo que falhou.
- **Escala a zero**: `minScale: 0` faz a instância desligar ociosa ("Application is shutting down") — normal, não é queda.

## 3. Relatório
Linha do tempo em UTC (deploy, gasto, desligamento, religamento, testes), a causa, o estado atual de cada serviço e as opções, cada uma
dizendo o que muda e quem precisa decidir. Ação no GCP só depois de um "sim" explícito; depois de agir, um único teste de saúde e o aviso
da propagação.
