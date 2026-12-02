# API de teste — api-v2 (NaRota)

Configuração lida pela skill global `api-teste`. O front é o `painel-narota` (pasta irmã); o emissor .NET e o Lazarus não sobem no
teste: as URLs do emissor apontam para `http://127.0.0.1:3998/`, que fica fechada (emissor fora do ar, 400 previsto nos roteiros)
salvo quando um roteiro sobe ali um emissor falso em Node (`Login/Autenticar` mais as respostas do caso) para testar sucesso e
rejeição da SEFAZ, como o `fase5-parte1.mjs`.
`<scripts>` = `claude-skills/projetos/api-v2/api-teste/scripts`; rode `node <scripts>/ambiente.mjs` a partir da raiz do api-v2 (ou
da pasta acima dela, ou com `API_V2=<pasta>`).

- **Do usuário (não derrubar)**: API em 3000, `ng serve` em 4200. **Teste**: API em 3999 (o script recusa parar a 3000) e emissor
  falso em 3998 (só durante o roteiro que o sobe).
- **Nunca** usar o banco `narota_v2` nem homologação ou produção. O teste usa o banco vazio `narota_api_teste_documentos`, criado pelo
  Flyway na subida; os roteiros criam as empresas `testedocs` e `outraemp` pelo fluxo normal.
- `PGPASSWORD` (senha do PostgreSQL local) no ambiente do processo, sem exibir; se não estiver definida, peça ao usuário.

1. **Banco**: `node <scripts>/ambiente.mjs banco` derruba e recria o banco de teste vazio. Recriar antes de rodar todos os roteiros,
   que esperam começar do zero.
2. **API**: `node <scripts>/ambiente.mjs api <scratchpad>` encerra só o que escuta na 3999, compila com o JDK 21 (Eclipse Adoptium ou
   `JAVA_HOME_21`; o `java` do PATH não serve) e Lombok 1.18.42 em modo offline (`--online` se faltar dependência), copia o jar para
   `<scratchpad>/api-teste.jar` e sobe com o perfil `hom`, o banco de teste, o lock transacional do Flyway desligado (senão a
   migração trava), o JobRunr desligado, o emissor na 3998 e a Rodobank desligada. Espera `/token` responder; log em
   `<scratchpad>/api-teste.log`. `--sem-build` reaproveita o jar.
   - Sem proxy morto na JVM: o Firebase precisa falar com o Google na subida (o bean do Storage), senão a API não inicia.
   - O fuso da JVM é UTC (`ApiNarotaApplication`); datas comparadas com o banco passam pelo fuso dele.
3. **Roteiros**: `node <scripts>/ambiente.mjs roteiros [--filtro fase4] [--api http://localhost:3999]` roda `scripts/roteiros/*.mjs`
   em ordem alfabética (um depende do anterior) e soma `Resultado: X ok, Y falha(s)`. Cada roteiro fala com a API por `fetch` e com o
   banco pelo `psql` (para preparar cenários e conferir o gravado). Parte nova de funcionalidade → roteiro novo `faseN-parteM.mjs`
   no mesmo formato (`confere(nome, condição, detalhe)` e a linha `Resultado:` no fim), cobrindo também os cenários de erro.
   - **Tudo de uma vez**: `node <scripts>/ambiente.mjs completo <scratchpad> [--sem-build] [--filtro fase4] [--manter]` recria o
     banco, sobe a API, roda os roteiros e para a API no fim (`--manter` a deixa no ar). É o caminho para validar uma parte: os
     roteiros não são idempotentes, então rodá-los de novo no mesmo banco dá falhas que não são bugs.
   - Token mestre da criação de empresas, chave do emissor e chave das credenciais: valores só de teste que o `ambiente.mjs` passa
     à API na subida (o api-v2 lê os segredos de variáveis de ambiente); o token mestre chega aos roteiros em `TOKEN_MESTRE`.
   - Inserir usuários, rotas e vínculos de grupo pelo `psql` com id a partir de 100000 (`greatest(max(id), 100000) + 1`): o
     Hibernate reserva os ids baixos em blocos e um `max(id) + 1` colide depois com o que a API cria (409 `REGISTRO_DUPLICADO`).
     `grupos_usuarios` não tem default no id.
   - Certificados A1 de teste (autoassinados, um válido e um vencido) em `roteiros/dados/`.
4. **Login**: `GET /token` com `Authorization: Basic base64(<usuario>@<empresa>:<senha>)` → `usuario.auth_token`, enviado como
   `Authorization: Token <auth_token>`. Usuário de teste: `testedocs@testedocs` (senha no `fase1.mjs`).
5. **Isolamento**: a outra empresa (`outraemp`) não pode ver nem alterar o que é da `testedocs` (lista vazia ou 404), e quem não tem a
   permissão leva 403.
6. **Front** (`painel-narota`): `environment.ts` aponta fixo para `http://localhost:3000`. Para conferir telas, suba a API de teste com
   `--porta 3000 --porta-do-usuario` **só depois de confirmar que a 3000 está livre** (a API do usuário não pode estar no ar) e rode
   `npx ng serve --port 4200` no painel. Login no navegador: faça o `GET /token` pela própria página (`fetch`) e grave
   `tokennrt`, `nomenrt`, `idnrt`, `loginnrt` e `empresart` no `localStorage`; as rotas usam hash (`/#/...`).
   - Estado alterado pelo devtools (`ng.getComponent`) fica fora da zona: chame `ng.applyChanges(componente)` para atualizar a tela.
   - No Windows, encerrar o `ng serve` em segundo plano deixa o `node` vivo: pare-o pela porta (`ambiente.mjs parar 4200`).
7. **Ao terminar**: `node <scripts>/ambiente.mjs parar` (3999, ou a porta usada) e, se subiu, `parar 4200`. O banco de teste fica.
