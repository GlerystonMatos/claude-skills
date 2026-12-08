---
name: avisos-build
description: Resolve os avisos (warnings) do build do projeto atual sem mudar o comportamento — roda o build com os detalhes ligados (API obsoleta no Maven, build completo no .NET, ng build e lint no Angular, compilar-delphi no Delphi), agrupa os avisos por causa, separa os do código dos que vêm de dependências ou ferramentas, propõe a correção de cada grupo com recomendação (corrigir na causa, nunca desligar o aviso no projeto inteiro), aplica depois do ok e prova com o build e os testes que os avisos sumiram. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/avisos-build.md) para o comando de build, o SDK e as regras de correção. Use quando o usuário pedir "resolva os avisos do build", "o build tem vários warnings", "dá para tirar esses avisos?" ou chamar /avisos-build.
argument-hint: "[projeto ou pasta]"
---

# Avisos do build

1. **Configuração**: na raiz do projeto, rode
   `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" avisos-build`. Ela diz o comando de build
   com os avisos detalhados, o SDK a usar e as regras de correção do projeto. `SEM CONFIGURACAO` → descubra pelo projeto e, no fim,
   proponha gravar `projetos/<repositorio>/avisos-build.md`, seguindo as regras do `claude-skills`:
   - `pom.xml` (Maven): `./mvnw clean package -Dmaven.compiler.showDeprecation=true -Dmaven.compiler.showWarnings=true`, com o JDK da
     versão do `pom.xml` (`<java.version>`) no `JAVA_HOME`; sem a opção, o javac resume a API obsoleta em "uses or overrides a
     deprecated API" sem dizer a linha.
   - `*.sln`/`*.csproj` (.NET): `dotnet build --no-incremental` (o build incremental omite os avisos de projetos já compilados).
   - `angular.json`/`package.json` (front): `npm run build` (ou `ng build`) e o lint do projeto (`npm run lint`).
   - `*.dproj` (Delphi): a skill `compilar-delphi` com `Build`, que lista os warnings e hints.
2. **Rodar** o build com tempo limite longo e o log inteiro no scratchpad, nunca dentro do projeto. Build que falha → relate o erro e
   pare: avisos só depois de compilar.
3. **Levantar**: liste os avisos únicos (arquivo:linha e mensagem; o mesmo aviso em módulos ou passadas diferentes conta uma vez) e
   agrupe por causa (ex.: "API marcada para remoção", "campos do destino sem mapeamento", "variável não usada"). Separe:
   - **do código**: apontam para um arquivo do repositório; dá para corrigir;
   - **de fora**: dependência, plugin, ferramenta ou ambiente (ex.: pacote npm obsoleto, aviso do Maven sobre o próprio plugin,
     `[WARNING] Tests run ... Skipped`). Mostre, mas a correção (atualizar versão, configurar ferramenta) só com pedido;
   - **gerados**: em arquivo gerado (MapStruct, metamodelo do JPA, migrations geradas) → a correção vai na origem que o gera.
4. **Propor**, antes de mudar qualquer arquivo: por grupo, a causa, a correção recomendada, a alternativa e se o comportamento muda.
   Regras:
   - corrigir na causa: API obsoleta → o substituto indicado na documentação ou no próprio aviso, com o mesmo efeito;
   - não desligar o aviso no projeto ou na classe inteira (`-nowarn`, `NoWarn`, `unmappedTargetPolicy = IGNORE`, `eslint-disable`
     no arquivo): esconde também os próximos. Supressão só pontual e quando não há correção, dizendo por quê;
   - correção que muda comportamento (outro timeout, outra validação, campo que passa a ser copiado) → diga isso e trate como decisão
     do usuário;
   - aviso que revela bug (ex.: campo que deveria ser copiado e não é) → aponte como bug, separado da limpeza.
   Espere o ok do usuário.
5. **Aplicar** as correções aprovadas mantendo o final de linha de cada arquivo e o estilo do projeto (`CLAUDE.md`).
6. **Provar**: rode o mesmo comando do passo 2 e os testes. Relate a contagem antes e depois por grupo, os avisos que ficaram e por quê,
   e o resultado dos testes. Aviso novo que apareceu (o javac e o tsc param de listar avisos depois de um limite) → volte ao passo 3.
7. **Checklist**: o que pode mudar para o usuário (telas e endpoints dos arquivos alterados) entra no checklist pela skill
   `checklist-prompt`.

Não atualize versões de dependências, não mude a configuração do compilador para esconder avisos e não faça commit sem pedido.
