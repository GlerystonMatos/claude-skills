Base: argos

# Antes do commit — Cargas Web

Itens do Cargas Web além da base. `<doc>` = `cargas-doc`, `<back>` = `cargas-back` (`Cargas.slnx`, testes em `Cargas.Testes`),
`<front>` = `cargas-front`. Vale para o branch `gm/argos`; o `gm/projetos` está na estrutura antiga.

1. **Coleção do armazenamento** (no lugar do item 1 da base: não há `ServicoIntegridadeDados` nem migrador ainda): nome só em
   `CaminhosDados`; documento novo entra em `<doc>/dados.md` e, se os roteiros precisarem, em `cargas-testes/base-ficticia/`. A
   quantidade de partições de uma `DefinicaoColecao` existente não muda.
2. **Permissão nova**: `Nucleo/Perfis/CatalogoPermissoes.cs` (código do Delphi quando existir) + `consultar` em
   `components/navegacao.ts`. O front lê o catálogo da API; não há `catalogoPermissoes.ts`.
3. **Vínculo novo** entre cadastros: a exclusão do cadastro referenciado passa a conferir, com teste.
4. **Espelho de tipos**: records da API e do Nucleo × `src/api/tipos.ts` e `src/api/<area>Api.ts`. Não há tabela de endpoints: vale o
   `WithSummary`.
5. **Tela mudou** → seção em `cargas-back/Cargas.Api/Manual/<area>.md`. Regra mudou → `<doc>/<area>.md`.
6. **Diferenças aceitas** em relação ao Argos: lista em `<doc>/padroes.md`; não "corrigir" sem pedido, para não criar conflito nos
   rebases.
7. **Cópia dos padrões do Argos**: compare `<doc>/padroes/` com `<projetos>/argos/argos-doc/padroes/`
   (`diff -rq --strip-trailing-cr`) e copie do Argos o que mudou, nunca o contrário.
8. **Validação** além da base: `npm test` no `<front>`; `node cargas-testes/escopo-migracao.mjs`, `api.mjs` e `acesso.mjs` com o build
   em Release; tela alterada, o roteiro dela (`<doc>/testes.md`).
