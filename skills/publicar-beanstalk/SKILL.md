---
name: publicar-beanstalk
description: Publica uma API .NET no AWS Elastic Beanstalk (Windows/IIS) pela linha de comando, no lugar do Visual Studio com o AWS Toolkit — monta o pacote a partir do git, confere se a configuração é a do ambiente certo, compara a lista de arquivos com a versão que está no ar, testa a subida na máquina, envia só com a autorização do usuário para aquele ambiente e acompanha a troca, com o comando para voltar. Homologação primeiro; produção sempre com autorização própria. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/publicar-beanstalk.md). Use quando o usuário pedir "publique a API de documentos", "atualize o Beanstalk", "faça o deploy em homologação/produção" de um projeto publicado no Elastic Beanstalk.
argument-hint: "[hom | prd]"
---

# Publicar no Elastic Beanstalk

1. **Configuração**: na raiz do projeto, rode
   `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" publicar-beanstalk`. Ela diz a
   aplicação, os ambientes, o branch, o projeto, as opções e o endereço de saúde. Sem configuração, levante os ambientes com
   `aws elasticbeanstalk describe-environments` (só leitura) e proponha gravar `projetos/<repositorio>/publicar-beanstalk.md`.
2. **Login**: `aws sts get-caller-identity --profile <perfil>`. Expirado: peça ao usuário para rodar `aws login --profile <perfil>`.
3. **Ambiente**: o do argumento; na dúvida, homologação. Produção só depois de homologação testada pelo usuário.
4. **Pacote** (cerca de 2 minutos, não envia nada):

   ```bash
   node "<pasta desta skill>/scripts/publicar.mjs" pacote --profile <perfil> --regiao <regiao> --app <aplicacao> \
     --ambiente <ambiente> --ref origin/<branch> --projeto <x.csproj> --versao v<AAAAMMDD>-<hom|prd>-<versao> \
     --saida <scratchpad> --exige 'appsettings.json=<texto do ambiente>' --env "CHAVE=valor fictício"
   ```

   O código sai do git (worktree temporária), nunca da pasta de trabalho: arquivo ignorado, como certificado e log, não vai junto.
   O script **para** se a configuração for de outro ambiente, se a lista de arquivos mudar sem explicação ou se a aplicação não
   subir. Diferença de arquivos: procure o uso no código e só então repita com `--esperadas "<regex>"` citando os arquivos.
5. **Autorização**: mostre ambiente, versão atual e nova, commit, diferenças e se haverá parada (uma máquina só = fica fora do ar
   durante a troca). Publique apenas com o "sim" para **aquele** ambiente; o "sim" de homologação não vale para produção.
6. **Publicar** (até 15 minutos; em segundo plano):

   ```bash
   node "<pasta desta skill>/scripts/publicar.mjs" publicar --profile <perfil> --regiao <regiao> --app <aplicacao> \
     --ambiente <ambiente> --versao <a mesma> --saida <a mesma> --confirmo <ambiente> --url <endereco de saude>
   ```

7. **Relatar**: `PUBLICADO` ou o motivo da parada, as falhas durante a troca e o comando para voltar. Não volte a versão sem
   perguntar, salvo se o usuário já tiver combinado.

Variáveis de ambiente do Beanstalk podem ter senha: liste só os nomes, nunca os valores. Não apague versões antigas.
