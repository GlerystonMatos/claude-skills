# Antes do commit — Luna

Itens específicos lidos pela skill global `antes-do-commit`. Assistente de voz em C#/.NET no terminal do Windows (`src/Luna`), com
aplicativo Android (`src/Luna.Android`) e código comum (`src/Luna.Comum`); não segue o padrão do Argos.

**Relacionados**: `../luna-brain` (personalidade e memória do usuário). Campo novo, renomeado ou removido em `Configuracao` ou
`Personalidade` → avise no relatório o que o `config.json` ou o `personalidade.json` de lá precisa acompanhar; a própria Luna grava
nele, então não o altere.
**Espelho de tipos**: não há; PC e aplicativo usam os mesmos records de `src/Luna.Comum/Remoto`.

## Itens específicos

1. **PC e aplicativo juntos**: comportamento, texto ou tela que existe nos dois muda nos dois, salvo o que não faz sentido no aparelho
   (teclado, mouse, escuta contínua). O padrão do aplicativo segue as configurações do PC. Conta ou regra comum fica em `Luna.Comum`,
   que não depende do Windows.
2. **Protocolo**: mensagem de `Luna.Comum/Remoto` mudou de forma incompatível? Suba `Protocolo.Versao` e avise no relatório que o PC
   e todos os aparelhos precisam ser atualizados juntos, porque versões diferentes não se conectam.
3. **Comandos no README**: frase, tecla, item de menu ou ajuste novo, mudado ou removido → seção **Todos os comandos** (tabelas do PC e
   do celular) e a seção que o explica. Confira se as regras reconhecem cada frase de exemplo: `luna.exe --interpretar "frase"` no PC;
   no celular, `DoAparelho.Ler`, com teste em `DoAparelhoTestes`. Configuração nova → tabela da seção do
   cantinho e a lista de `src/Luna/Nucleo/Contexto.cs`, que a IA lê.
4. **Versão e novidades**: o que o usuário percebe entra na versão aberta, no topo do `NOVIDADES.md`, na linguagem dele. O número
   (`<Version>` de `src/Luna/Luna.csproj`, lido também pelo aplicativo) só sobe a pedido: o primeiro, quando muda o jeito de usar; o
   segundo, a cada melhoria ou correção. Se a versão do topo já estiver em `origin/main`, pergunte antes se é hora de incrementar.
5. **Microfone e privacidade**: no celular, o microfone só abre com um toque ou enquanto ela fala, para ouvir o nome; com a tela
   bloqueada, comando no PC e dado pessoal pedem o desbloqueio; notificação lida não vai ao PC nem à IA sem pedido. Mudou algo disso?
   Atualize **Privacidade e limites** no README.
6. **Ação que altera algo** (enviar, apagar, fechar, ligar, mudar a agenda, pedir à IA) continua com a confirmação que tinha.
7. **Voz**: a **Luna 1.0** não muda (mistura, tom, ritmo e leitura); correção de pronúncia entra só na 2.0, em `Voz/Pronuncia.cs`.
8. **Desenho**: `testes/Luna.Testes/Desenho.txt` só é refeito quando a mudança no visual for de propósito, e isso vai no relatório.
9. **Fora do commit**: `app/`, APK, modelos de voz, gravações, capturas de tela, dados do `luna-brain` e número de série de aparelho.

## Regras básicas

- **Comentários são permitidos** (exceção à regra geral): `///` sem tags, curtos, dizendo o porquê, em português.
- `var` e desconstrução são o estilo do projeto; nomes, textos e testes em português.

## Finais de linha

LF e UTF-8 sem BOM (`.gitattributes`). Exceção: os `.ps1` têm BOM, para o Windows PowerShell ler os acentos; não o remova.

## Validação

- `dotnet test testes\Luna.Testes` (0 avisos, tudo verde). Para ir mais rápido: `dotnet build` uma vez e depois dois
  `dotnet test --no-build` ao mesmo tempo, com filtros complementares.
- `src/Luna.Android` ou `src/Luna.Comum` mudou: `.\instalar-android.ps1 -SoGerar` compila o aplicativo (0 avisos), que os testes não
  cobrem. Se ele fechar ao abrir com "Invalid compressed assembly descriptor", apague `bin` e `obj` de `src/Luna.Android` e gere de
  novo.
- `.\instalar.ps1` no fim de toda mudança. Com aparelho no cabo, `.\instalar-android.ps1 -Aparelho <série>` e abrir o aplicativo para
  conferir a tela, em pé e deitado; sem aparelho, dizer que ficou pendente. Outra sessão pode estar usando o mesmo aparelho: veja o que
  está na frente antes de abrir a Luna.
