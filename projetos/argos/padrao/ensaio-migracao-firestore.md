# Ensaio de migração no Firestore — base do padrão do Argos

Base comum lida pela skill global `ensaio-migracao-firestore` quando a configuração do projeto começa com `Base: argos`. A
configuração do projeto preenche: `<back>`, `<projeto Api>`, `<exe>`, `<projeto Armazenamento>` (pasta e namespace), `<branch em
produção>`, `<porta API>`, as coleções e o que conferir no fim.

- **Backup**: `dados/dados.zip` na raiz do repositório (o usuário mantém ali o backup mais atual de produção, baixado em Backup e
  dados); outro caminho informado na chamada vale no lugar.
- **Código de produção**: `git archive <branch em produção> <back>/<Projeto>.Nucleo <back>/<projeto Armazenamento> <back>/Directory.Build.props`
  para `<ensaio>/producao`.
- **Ferramentas**: copie `<central>/projetos/argos/padrao/ensaio-migracao-firestore/ferramentas/{semear,conferir}` para `<ensaio>` e
  compile (Release) passando `-p:ArmazenamentoProducao=<ensaio>/producao/<back>/<projeto Armazenamento>/<projeto Armazenamento>.csproj`
  (semear), `-p:ArmazenamentoNovo=<raiz>/<back>/<projeto Armazenamento>/<projeto Armazenamento>.csproj` (conferir) e
  `-p:NamespaceArmazenamento=<namespace>`. Rode com `ENSAIO_PROJETO=demo-<repo>-ensaio` e `FIRESTORE_EMULATOR_HOST=127.0.0.1:<porta do emulador>`:
  `dotnet semear.dll <backup extraído> <ensaio>/lido-antes` e
  `dotnet conferir.dll <ensaio>/lido-antes <coleção antiga> <coleção nova> MigracaoCopia_ MigracaoVersao`. O semear usa o construtor
  `ArmazenamentoFirestore(projeto)` (espaço único) e o conferir `ArmazenamentoFirestore.CriarBanco` + `(banco, projeto, coleção)`;
  se o adaptador do projeto mudar essas assinaturas, ajuste as cópias no `<ensaio>`.
- **API**: `dotnet publish <projeto Api> -c Release -o <ensaio>/api` e um script de subida igual ao da `api-teste` (chaves do `.env`
  sem exibir, JWT qualquer, proxy morto), trocando `ARMAZENAMENTO__PROJETO_FIRESTORE` por `demo-<repo>-ensaio` e acrescentando
  `FIRESTORE_EMULATOR_HOST` e `NO_PROXY=localhost,127.0.0.1`; log em `<ensaio>/api.log`. A linha "Armazenamento de dados: Firestore
  (… emulador em 127.0.0.1:<porta>)" confirma o emulador.
- **Queda**: encerre o processo `<exe>` cujo caminho está em `<ensaio>\api\` (PowerShell: `Get-CimInstance Win32_Process` filtrando
  `ExecutablePath`), nunca pelo nome só.
- **Cache acima de 1 MiB**: copie um `GantData*.json` do backup multiplicando os registros de um usuário até ~3 MB, com nome de usuário
  inexistente (vira órfão esperado na integridade).
- Portas: emulador 8790; API a da `api-teste`.
