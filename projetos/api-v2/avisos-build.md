# Avisos do build — api-v2 (NaRota)

Configuração lida pela skill global `avisos-build`.

**Comando** (PowerShell, na raiz): com o JDK 17 da máquina no `JAVA_HOME` (o mesmo que gera a versão; ex.: Corretto 17.0.18 em
`C:\Program Files\Amazon Corretto\jdk17.0.18_9`):

```powershell
$env:JAVA_HOME="<JDK 17>"; ./mvnw clean package "-Dmaven.compiler.showDeprecation=true"
```

Conta como aviso do código só a linha `[WARNING] /C:/...java:[linha,coluna]`; o `[WARNING] Tests run: ..., Skipped: N` é dos testes
ignorados de propósito.

## Regras do projeto

- **MapStruct** (`DtoMapperControllers`, `DtoMapperServices`): "Unmapped target properties" → um `@Mapping(target = "...", ignore =
  true)` por campo, ao lado dos outros do método; nunca `unmappedTargetPolicy` no `@Mapper`. Antes, confira se o campo não deveria
  vir da origem: em método com `@MappingTarget` (atualização), ignorar mantém o valor salvo; nos outros, o campo fica nulo, como já
  ficava.
- **Spring Boot 3.4 / Spring 6.2**: `RestTemplateBuilder.setConnectTimeout`/`setReadTimeout` → `connectTimeout`/`readTimeout`;
  `UriComponentsBuilder.fromHttpUrl` → `fromUriString`.
