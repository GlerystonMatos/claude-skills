# Explicar funcionalidade — Cargas

Configuração lida pela skill global `explicar-funcionalidade`.

- **Código**: a maior parte das telas fica em `cargas/Fontes` (Delphi XE6). Fontes em Windows-1252: leia com
  `iconv -f cp1252 -t utf-8` para ver os acentos. O botão costuma ser achado pelo `Hint`/`Caption` no `.dfm` e o evento
  (`<Botao>Click`) no `.pas` da mesma unit.
- **Base de conhecimento**: `docs-kb/` (base RAG do assistente Argos), com as regras e o `config.json` da `doc-sync` deste projeto
  (`projetos/cargas/doc-sync/`). URLs não permitidas também barram o `-dev` no `check`: cite a constante e a rota, sem `http://...`.
- **Saída da mensagem**: `<projetos>` (raiz da pasta de projetos), por exemplo `<projetos>\mensagem-cliente-consulta-cnpj.txt`.
- **Integrações já existentes** para citar quando o cliente perguntar o que a funcionalidade não traz: consulta de cadastro da SEFAZ
  pelo ACBr (Inscrição Estadual e situação no ICMS), FortesDoc e Meu Danfe (NF-e pela chave).
