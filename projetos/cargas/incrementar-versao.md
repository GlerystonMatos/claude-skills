Esquema: ver

# Incrementar versão — Cargas

Configuração lida pela skill global `incrementar-versao`.

- **Versão do banco**: `.set ScriptVersion = <n>` em `cargas/Fontes/update.sql` e `cargas/Fontes/updateMSSQL.sql` (precisam ser
  iguais). O `ScriptVersion` de `Gera_Atualizador_Cargas*/update.sql` é cópia antiga: não usar.
- **`.ver` ativos**: `cargas/Fontes/cargas32.ver` (principal, UTF-8 com BOM, CRLF, tabs, itens direto na `<Versao>`, sem
  `<Modulo>`). Os dos processos (`CaTray`, `CaImportaXML`, `CaProcessEDI`, `CaBaixaPorImagem`, `CaEnvioOcorrencia`,
  `ApiSOAPFortesDoc/CaFortesDoc.ver`, `CargasSacSincronizador`, `VeicaEventSincronizador`) só mudam quando o próprio projeto muda
  ou na liberação de versão feita pela equipe.
- **Não atualizar**: `cargas/Fontes/cargas32Old.ver`, as cópias em `Gera_Atualizador_Cargas*/` e `Gera_Atualizador_FileTranslator/`,
  e `CaProcess/CaProcess.ver` (parado desde 2017, mesmo usando units de `cargas/Fontes`).
- **Mapa de pastas**: `cargas/Fontes/` → `cargas32.ver`; `<Projeto>/` → `<Projeto>/<Projeto>.ver`.
- **`cargas32.ver` sempre junto**: por ser a aplicação principal, quando outro projeto do repositório muda (ex.: um `Ca*`), a
  versão do `cargas32.ver` também sobe, com o mesmo tipo de incremento (release ou build), mesmo sem mudança em `cargas/Fontes`. Os
  itens repetem os do `.ver` do projeto, começando por "No <Projeto>, ..." (ex.: "No CaEnvioOcorrencia, na integração com a
  SSW, ..."). Recomende os dois `.ver` na pergunta.
- **Caminho de menu**: o caminho da tela sai das `Caption` dos `TMenuItem` aninhados em `cargas/Fontes/PrCargas.dfm` (procure o
  `OnClick` que abre a tela em `PrCargas.pas`).
- **Commit** (só com pedido): com chamado, `TEL - <número> - <Cliente> - <descrição>`; sem chamado, um resumo simples
  ("Ajuste no processamento da Estatística da Empresa/Filial").
