# Antes do commit — painel-narota

Itens específicos lidos pela skill global `antes-do-commit`. Front Angular com PrimeNG; não segue o padrão do Argos.

**Relacionados**: `../api-v2`.
**Espelho de tipos**: `src/app/interfaces` × DTOs e forms da api-v2.
**Documentos do trabalho**: os da pasta acima do repositório, como na configuração do `api-v2`.

## Itens específicos

1. **Tela nova ou alterada**: specs do componente atualizados (spies de serviço com todos os métodos chamados no `ngOnInit`); erros
   da api lidos com `lerErroDocumento` (texto puro) ou o mapa de campos (422) no próprio campo.
2. **Permissões**: botão escondido sem a permissão, além do 403 da api (`Util.temPermissao`).
3. **Textos**: pt-BR, nada novo com o nome "fiscal"; cores pelas variáveis `--narota-*`.
4. **Documentação**: `CHANGELOG.md` (`[Não lançado]`) e os passos de homologação no roteiro de testes.

## Finais de linha

LF em todos os arquivos.

## Validação

`npx ng test --watch=false --browsers=ChromeHeadless` e `npx ng build --configuration production` (o projeto não tem script de lint).
