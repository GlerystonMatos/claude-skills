# Antes do commit — api-v2 (NaRota)

Itens específicos lidos pela skill global `antes-do-commit`. Java 17/Spring Boot 3.4 com Flyway; não segue o padrão do Argos.

**Relacionados**: `../painel-narota` (painel), `../narota-emissor` (emissor .NET de CT-e/MDF-e) e `../emissor-lazarus` (ACBr).
**Espelho de tipos**: DTOs e forms de `controller/dto`, `controller/form` e `service/dto/emissor` × interfaces de
`../painel-narota/src/app/interfaces`; DTOs enviados ao emissor × `../narota-emissor/NaRota.Domain/Dto`.
**Documentos do trabalho** (pasta acima do repositório): `LEVANTAMENTO_MELHORIAS.md`, `PLANO_EMISSAO_DOCUMENTOS.md`,
`ROTEIRO_TESTES_EMISSAO_DOCUMENTOS.md` e `checklist-validacao-gm-emissao-documentos.md`.

## Itens específicos

1. **Schema** mudou? Nova migration `V0001_NNNN__descricao.sql` com o próximo número livre; migration já aplicada não se edita.
   Migration que mexe em dados existentes (chave única, `NOT NULL`) prepara os dados antes, e o roteiro de testes ganha o passo de
   homologação num banco com dados. Atualizar o "currently up to `V0001_NNNN`" e a lista de migrations do `CLAUDE.md`.
2. **Multiempresa**: acesso por ID filtra a empresa logada; unicidade de negócio (placa, RENAVAM, chassi, CNPJ) é por empresa.
3. **Endpoint** novo ou alterado: `@PreAuthorize` com as permissões do domínio (`EMITIR_CTE`, `GERENCIAR_CADASTROS_DOCUMENTOS`,
   `ADMIN_USER` etc.); erro de negócio é `NegocioException` (400 com texto puro, lido pelo `lerErroDocumento` do painel); erro de
   campo é 422 com o mapa de campos. Nada novo com o nome "fiscal" (usar "Documentos").
4. **CT-e/MDF-e**: todo fluxo com erro continua permitindo corrigir e reenviar; documento com erro nunca prende CT-e, número nem
   romaneio.
5. **Roteiro da api**: mudança de endpoint ou regra → roteiro em `claude-skills/projetos/api-v2/api-teste/scripts/roteiros`
   (novo `faseN-parteM.mjs` por parte, ou ajuste dos que quebram), com commit e push no claude-skills.
6. **Documentação**: `CHANGELOG.md` (`[Unreleased]`), `CLAUDE.md` quando muda serviço, endpoint ou migration, e os documentos do
   trabalho (item marcado como feito com o parágrafo "Feito em", passos de homologação no roteiro, status no plano).

## Finais de linha

O `.editorconfig` pede LF, mas há arquivos versionados em CRLF (ex.: `EmissorConst.java`): manter o final de linha de cada arquivo.

## Validação

- `./mvnw.cmd -q -o test` (unitários; somar os `target/surefire-reports/*.xml` para o total);
- skill `api-teste`: `node <claude-skills>/projetos/api-v2/api-teste/scripts/ambiente.mjs completo <scratchpad>` com
  `PGPASSWORD` no próprio comando, num banco novo (todos os roteiros verdes).
