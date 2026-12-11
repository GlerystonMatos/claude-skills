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
5. **Campos obrigatórios** (padrão em `docs/padroes-de-tela.md`, item Campos de formulário; referência: cadastro de usuários): nos
   arquivos alterados, procurar e corrigir
   - `[class.ng-invalid]`/`[class.ng-dirty]` escritos à mão (o campo com erro usa `[attr.aria-invalid]` e o ícone `dica-erro`);
   - erro de campo avisado só em toast (`avisar(..., 'warn', ...)` ou `messageService.add` com mensagem de campo);
   - botão de confirmar desabilitado por validação (`[disabled]` com a regra do formulário): fica ativo e valida ao clicar;
   - validação sem `focarPrimeiroErro()` ou sem limpar o erro ao alterar o campo (`semErro`, com `(onChange)` nos `p-select`);
   - rótulo de campo obrigatório sem ` *` (ou opcional com ele) e cor de rótulo no CSS da tela fora de `:where(...)`.

## Finais de linha

LF em todos os arquivos.

## Validação

`npx ng test --watch=false --browsers=ChromeHeadless`, `npm run lint` (oxlint, sem avisos) e `npx ng build --configuration production`.
