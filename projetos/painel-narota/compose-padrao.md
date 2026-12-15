# Compose — painel-narota (NaRota)

Configuração lida pela skill global `compose-padrao`. As decisões comuns (composes separados, rede `narota_net`, ordem de subida)
estão em `projetos/api-v2/compose-padrao.md`.

## Decisões do projeto

- **Angular 19, não Vite**: a URL da API vem do build arg `API_URL` (padrão `http://localhost:5000`, a porta da api-v2 no Docker). O
  `Dockerfile` grava o `src/environments/environment.prod.ts` só dentro da imagem e roda `ng build --configuration production`; os
  `environment*.ts` do repositório não mudam (o `CLAUDE.md` proíbe alterar o hom e o prod).
- Saída do builder `application` em `dist/browser`, servida por `nginx:1.27-alpine` na 8080; compose publica `3003:8080`.
- **nginx**: igual ao do Argos, menos o cache das pastas. Os arquivos com hash do Angular ficam na raiz
  (`location ~* "-[A-Z0-9]{8}\.(js|css|...)$"` com `immutable`); `/assets/` não tem hash e fica com `no-cache`.
- Sem `depends_on` da API (outro compose): suba a api-v2 antes.
- Nomes: imagem `narota/painel:latest`, container `painel-narota`, serviço `narota_painel`.
