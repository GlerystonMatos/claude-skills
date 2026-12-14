# Apagar branch — painel-narota

Configuração lida pela skill global `apagar-branch`. O `origin/HEAD` aponta para `origin/producao`, mas os branches de trabalho
entram por pull request em `origin/desenvolvimento`, que depois é integrado em `producao`.

- **Branches permanentes** (nunca são candidatos nem podem ser apagados): `desenvolvimento` e `producao`.
- **Referência para conferir se está integrado**: `origin/desenvolvimento`; considere integrado também o que estiver em
  `origin/producao`.
- Prefixo de iniciais diferente de `gm/` indica branch de outra pessoa; diga isso na pergunta.
