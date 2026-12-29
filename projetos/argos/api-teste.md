Base: argos

# API e front de teste — Argos

- `<back>` = `argos-back`, `<projeto Api>` = `Argos.Api`, `<front>` = `argos-front`.
- **Portas**: do usuário 5180/5003 (não derrubar); teste API 5190, front 5191.
- **Dados**: `dados/` da raiz → `<scratchpad>/api/dados/` (fica ao lado do exe). `<dados>` = `<scratchpad>/api/dados`,
  `<modelo>` = `argos`. O bootstrap, sem `AppUsuarios.json`, não lista usuários nem carrega Cronômetro e parte das Configurações —
  use só se o usuário pedir.
- **Multiempresa**: depois da migração `0047-empresa-padrao`, os documentos da empresa ficam em `dados/empresas/padrao/`. Se a cópia já
  tem `empresas/padrao/AppUsuarios.json`, use `<dados>` = `<scratchpad>/api/dados/empresas/padrao`; senão (cópia ainda no espaço
  antigo), a raiz da cópia, e a API migra ao subir. O login é `usuario@sufixo`: no `sessao`, passe `--sufixo padrao`; no curl,
  `teste-validacao@padrao`.
- **Nunca** usar o Firestore de produção.
- **Variáveis próprias**: `ARMAZENAMENTO__PROJETO_FIRESTORE` **vazia** (arquivos JSON) — ou `FIRESTORE_EMULATOR_HOST` para o emulador;
  `NO_PROXY=.atlassian.net` se o Jira real for necessário (Google/Gemini continuam bloqueados).
- **Log**: a linha "Armazenamento de dados: arquivos JSON em …scratchpad…".
- `<chave sessão>` = `argos:sessao` (de `api/sessao.ts`).

## Troca de versão com a aba aberta

Rode quando a mudança tocar em carregamento sob demanda, `versao.json`, retomada da tela ou `App.tsx`. Substitui o passo 5 da base.

1. Gere as versões com `npx vite build --emptyOutDir --outDir <scratchpad>/distA` (e `distB`, `distC`), cada uma com um `VITE_API_URL`
   diferente, para mudar os nomes dos arquivos: `http://localhost:5190`, `http://127.0.0.1:5190` e `http://localhost:5190/`.
2. `node <scripts>/servidor-versoes.mjs <scratchpad> 5191` imita o nginx (404 em `/assets/` que não existe). A sessão do passo 7 da base
   vai para `<scratchpad>/sessao-teste.txt`. `/__trocar?v=distB` publica outra versão, `&sem` esconde o `versao.json` (sem download
   antecipado) e `/__faltantes` lista os 404.
3. Confira:
   - **com** `versao.json`: abrir a versão A, publicar a B e abrir outra tela — nenhum 404 e a faixa de nova versão (a verificação tem
     intervalo de 5 min: adiante o `performance.now` da página e dispare `visibilitychange`);
   - Atualizar com um formulário preenchido pergunta antes, e Voltar mantém o texto; sem nada aberto, volta para a mesma tela;
   - **com** `&sem` e uma versão ainda não aberta no navegador (o cache guarda os arquivos): tela que falta mostra "Atualizando o
     Argos…" e reabre nela; parte que falta dentro de um formulário vira aviso sem apagar o que foi digitado; rascunho no chat impede
     a recarga automática.
