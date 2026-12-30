Base: argos

# Igualar ao Argos — Cargas Web

- **Correspondência**: `argos-front/src` ↔ `cargas-front/src`, `argos-back/Argos.*` ↔ `cargas-back/Cargas.*` (`Cargas.slnx`,
  `Cargas.Testes`), `argos-doc/` ↔ `cargas-doc/`.
- **Diferenças aceitas**: seção própria de `cargas-doc/padroes.md`. Antes de igualar algo que está lá, avise que aumenta o conflito nos
  rebases com o `gm/projetos` (`cargas-doc/rebase.md`).
- **Sem equivalente**: a navegação é por abas internas (`components/navegacao.ts`), sem React Router; lista de cadastro usa
  `ListaCadastro`, não `CartaoCadastro`; não há Painel nem troca de empresa.
- **CSP**: `cargas-front/nginx.conf`.
- **Validação**: `npm run build`, `npm run lint` e `npm test` em `cargas-front`; `dotnet build Cargas.slnx` (0 avisos) e
  `dotnet test Cargas.Testes` em `cargas-back`; o roteiro da tela em `cargas-testes/`.
