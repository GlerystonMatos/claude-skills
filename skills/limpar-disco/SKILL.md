---
name: limpar-disco
description: Analisa o que ocupa o disco do Windows e ajuda a liberar espaço, sempre com a decisão do usuário — mede as pastas e os arquivos grandes só com leitura, investiga cada candidato (caches recriáveis, builds, Docker, backups, bancos, hibernação, paginação), apresenta as opções com ganho, risco e como recuperar, e só executa os itens que o usuário escolher, um a um; também compacta o disco virtual do Docker e confere se os containers voltaram. Use quando o usuário pedir "estou sem espaço em disco", "limpe o disco", "o que está ocupando espaço", "compacte o Docker" ou chamar /limpar-disco (no Codex, $limpar-disco).
---

# Limpar disco

**A decisão é sempre do usuário.** A skill analisa, mostra as opções e recomenda; quem escolhe é ele. Por isso:

- Nada é apagado, movido, compactado, parado ou reconfigurado sem um "sim" explícito para **aquele item**. "Limpe o disco" pede a
  análise, não autoriza nenhuma exclusão.
- As opções chegam sem nada pré-marcado. Silêncio, resposta ambígua ou aprovação de outro item não valem como "sim".
- O que surgir no meio (parar containers, mudar configuração, apagar algo a mais para completar um item) é uma decisão nova: pergunte.
- Se o que foi encontrado contradiz o que o usuário leu ao decidir (ex.: a imagem "recriável" não tem mais código), deixe o item de
  fora e pergunte.

## 1. Medir (só leitura)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "<pasta desta skill>\scripts\medir-disco.ps1"
```

Mostra o espaço livre, as maiores pastas, os arquivos acima de 1 GB, a paginação, a hibernação e o uso do Docker. O limite padrão é de
60 s; pasta que não terminou aparece como `sem tempo`. Para detalhar uma pasta: `-Pasta <caminho>` (aceita várias, separadas por vírgula).
A diferença entre o usado e a soma das pastas é "não medido" (áreas protegidas): diga isso, sem supor a causa.

## 2. Investigar cada candidato

Desça até o que de fato ocupa espaço e responda: o que é, quem usa, última alteração, dá para recriar, o que se perde.

- **Recriável**: `.angular/cache`, `node_modules`, `bin`/`obj`, caches de npm e NuGet, cache de build do Docker. Confira se não está no
  git e se nenhum processo usa a pasta.
- **Docker**: imagens sem container, volumes sem uso e arquivos grandes gravados dentro dos containers (`docker ps -s`). Imagem feita na
  máquina só é "recriável" se o compose ou o Dockerfile existir. Volume pode ser banco de dados: diga o que há nele.
- **Log que cresce**: leia uma amostra e ache a causa; esvaziar sem corrigir só adia. A correção é outra opção para o usuário.
- **Backups, dumps e bancos**: leia data, origem e tamanho restaurado, e veja se é a única cópia. Nunca os trate como lixo. Cópia única
  é para duplicar em outro lugar, não para apagar.
- **Sistema**: paginação (compare com o pico de uso), hibernação, instaladores do fabricante.

Não mostre senhas, chaves nem strings de conexão encontradas no caminho.

## 3. Apresentar as opções

Uma tabela por grupo (recriável, mover, depende do uso), do maior ganho para o menor, com: item e caminho, ganho, o que é, o que se perde,
como recuperar e a recomendação. Separe o ganho imediato do que só aparece depois de compactar o Docker. Página visual, só se o usuário
pedir e houver ferramenta para isso, sem nomes de clientes nem caminhos.

Termine perguntando **quais itens** ele quer e pare.

## 4. Executar só o que foi escolhido

1. Confira de novo o conteúdo do alvo logo antes de apagar e use o caminho exato, sem curinga.
2. **Mover** é copiar, comparar o SHA-256 e só então perguntar se o original pode ser apagado.
3. Docker: remova imagens pelo nome, sem `-f`; volumes, um a um. Nada de `docker system prune` nem `down -v`.
4. "Acesso negado": não contorne. Entregue o comando para o usuário rodar como administrador.
5. Um item falhou → siga com os outros escolhidos e relate.

## 5. Compactar o Docker (se escolhido)

O `docker_data.vhdx` não encolhe sozinho depois da limpeza. Avise antes que **todos os containers param por alguns minutos** e que o
Windows vai pedir permissão de administrador. Com o "sim" para isso:

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File "<pasta desta skill>\scripts\compactar-docker.ps1" -Autorizado
```

O script anota os containers em execução, para o Docker, compacta só esse disco com o `diskpart` e sobe tudo de novo, mesmo se a
permissão for recusada. Com outra distribuição do WSL em uso, ele para sem mexer em nada. Use tempo limite de 10 minutos.

## 6. Fechar

Meça de novo e relate: livre antes e depois, o resultado de cada item escolhido (feito, falhou, falta algo), os containers e o que volta a
crescer. As opções não escolhidas ficam como estão; não insista nelas.
