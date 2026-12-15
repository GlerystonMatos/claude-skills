# Compose — api-v2 (NaRota)

Configuração lida pela skill global `compose-padrao`. O que está aqui vale sobre a skill, que foi escrita para API .NET com front
Vite no mesmo compose.

## Decisões do projeto

- **Composes separados**: a api-v2 e o `painel-narota` têm cada um o seu `docker-compose.yml`; não há `depends_on` entre eles. Os dois
  entram na rede `narota_net` (chave e `name` iguais aos do `narota-emissor`, sem `external`), criada por quem subir primeiro. O aviso
  "a network with name narota_net exists but was not created for project" é esperado.
- **Ordem de subida**: `emissor-lazarus` → `narota-emissor` → `api-v2` → `painel-narota`. O `narota-emissor` chama o Lazarus por
  `host.docker.internal:5022`; a api-v2 chama o emissor pelo nome do container (`http://emissor-api/`, `http://documentos-api/`).
- **API Java de mercado**, não o padrão .NET do Argos: build com `maven:3.9-eclipse-temurin-17`, jar extraído em camadas
  (`-Djarmode=tools extract --layers --launcher`) e execução em `eclipse-temurin:17-jre-alpine` com usuário sem privilégios e
  `JarLauncher`. Porta 5000, **só HTTP** (TLS no proxy; o Spring Boot só abre uma porta com TLS nativamente): sem certificado nem
  `KESTREL_CERTIFICATE_PASSWORD`.
- **Healthcheck** em `GET /integridade` (público); o `/actuator/**` exige `NAROTA_ADMIN`. `start_period: 90s` por causa do Flyway.
- **Banco externo** no PostgreSQL da máquina: `jdbc:postgresql://host.docker.internal:5432/narota_api_local`, com
  `extra_hosts: host.docker.internal:host-gateway`.
- **Variáveis**: `env_file: .env` repassa o `.env` inteiro; o `environment` só define o que precisa de padrão no Docker (banco,
  URLs do emissor, `NAROTA_ROLLBAR_AMBIENTE` e as `APPPOSTO_*`, que não têm padrão no `application.yaml` e derrubam a subida).
  Obrigatórias com `${VAR:?}`: `NAROTA_DATABASE_PASSWORD` e `NAROTA_JWT_CHAVE` (≥ 32 caracteres, validada em `SegredosAplicacao`).
  Não pôr no `environment` variável opcional com padrão não vazio no `application.yaml`: vazia, ela anula o padrão.
- **Preparar o `.env` local**: senha do banco `1234` (a do `application-hom.yaml`), `NAROTA_JWT_CHAVE` gerada
  (`openssl rand -base64 48`), `NAROTA_EMISSOR_CHAVE_API` e `NAROTA_CREDENTIALS_KEY` copiadas sem exibir de
  `config/application-hom.yaml` (a chave da API é igual à `Seguranca__ChaveApi` do `.env.local` do `narota-emissor`).
- Banco vazio: `SPRING_FLYWAY_POSTGRESQL_TRANSACTIONAL_LOCK=false` no `.env` (o Flyway trava na `V0001_0058`).
- Nomes: imagem `narota/api:latest`, container `narota-api`, serviço `narota_api`. O comando comentado do `narota-emissor`
  (`grep "narota"` no `docker rmi`) também apaga esta imagem.
