# Medir layout — painel-narota

Configuração lida pela skill global `medir-layout`. O painel usa PrimeNG, não o tema do Argos: use o medidor próprio
`scripts/medir-painel.js` desta configuração no lugar de `scripts/medir-layout.js` da skill.

- **Padrões**: `docs/padroes-de-tela.md` do painel (o que vem do global, roteiro, exceções decididas e medidas de conferência).
- **Ambiente**: o usuário sobe a API (`localhost:3000`) e o painel (`npx ng serve`, `localhost:4200`); não suba nem derrube os dois.
  O usuário e a senha de teste são passados por ele no chat, só para o localhost: nunca grave nem repita esses valores.
- **Sessão**: fica na memória da página; recarregar desloga. Por isso a medição roda numa moldura (`iframe`) dentro de uma aba do
  próprio painel: abra `http://localhost:4200/#/politica-privacidade`, carregue o medidor e chame
  `await medirPainel.abrir(largura, altura, usuario, senha)`. A moldura dá o tamanho exato da tela sem redimensionar o Chrome; acima da
  largura da aba ela é reduzida só na imagem. Mudar CSS recarrega a moldura (e às vezes a aba): abra de novo.
- **Resoluções**: 1280×609 (a tela do usuário: 1920×1080 com zoom de 150%), 1280×720, 1366×768, 1536×864, 1920×960 e a faixa de
  740 a 820 px de altura; no celular, 390×844 (só rolagem lateral da página).
- **Funções**: `ir(rota)`, `tela()` (lista o que foge do padrão na tela aberta), `varrer([rotas])`, `abas(rota)`, `modais(rota)`
  (abre cada `p-dialog`/`p-drawer` pelo componente, anula a animação de abertura, que fica presa em 70% quando aberta por fora do
  Angular, e mede), `menu()` e `tabelasComRolagemLateral()`.
- **Rotas**: `home`, `dashboard`, `rotas-manuais` (e `rotas-manuais/<id>/emissao`, `rotas-manuais/<id>/ciot`),
  `rotas-manuais/acompanhamento`, `documentos`, `financeiro`, `usuarios`, `perfis`, `gruposusuarios`, `ocorrencias`,
  `tiposromaneio`, `veiculos`, `checklist-modelos`, `checklist-realizados` (e `/visualizar/<id>`), `dashboard-edi`, `edi-parceiro`,
  `edi-importacoes` (e `/<id>`), `edi-retornos`, `relatorio-ocorrencias`, `acompanhamento-emails`, `configuracao` (10 abas),
  `cadastros-documentos/participantes`, `cadastros-documentos/seguros-pedagio`, `rotas-redespacho`, `dashboard-motorista`,
  `redespacho-motorista`, `redespacho/<id>` e `administracao` (exige `usuarios.administrador_narota = true` no banco local; peça
  autorização, mostre o comando e volte ao valor anterior no fim).
- **Modais que dependem de dados**: abra pelos métodos da própria tela com um registro real (ex.: `abrirDetalhe`,
  `abrirCartaCorrecao`, `abrirCancelamento` em Documentos; `exibirRomaneio` na lista de rotas; `visualizarEmpresa`,
  `editarEmpresa`, `gerenciarUsuarios` na Administração). Sem dados locais, simule no componente sem gravar nada.
- **Exceções de propósito**: textos de opção (caixas de marcação e alternâncias) com 16 px; tabela de Configurações > Numeração
  cresce com as linhas; áreas que rolam por dentro listadas em `docs/padroes-de-tela.md`.
- **Tabelas**: nenhuma pode rolar na horizontal no desktop; a vertical rola os registros dentro do quadro.

## Sem API ou sem login: medição pelo Karma

Quando a API ou o painel do usuário não estão no ar, ou a tela precisa de dados que o banco local não tem, meça o componente
num Chrome sem janela com os serviços simulados, sem login e sem tocar dados.

1. Copie `scripts/modelo-medida.tmp.spec.ts` desta configuração para a pasta do componente, com nome terminado em `.tmp.spec.ts`.
   Ajuste os caminhos relativos, ponha o módulo da tela em `imports` e o componente em `createComponent`, e simule cada serviço
   com `{ provide: XService, useValue: { metodo: () => of(dados) } }` (`of` de `rxjs`) (os dados falsos ficam no próprio spec, um `it` por caso:
   poucos e muitos registros, erro, situação emitida...). Para permissões, `localStorage.setItem('tokennrt', jwtFalso({ roles:
   ['ADMIN_USER'] }))` de `src/app/testes/jwt-falso.ts`; para abrir um passo do assistente, `queryParamMap` com `passo`.
2. Da raiz do painel: `node <esta pasta>/scripts/medir-karma.js <caminho do .tmp.spec.ts>`. Sem outros argumentos mede nos três
   tamanhos de referência; para outros, passe o tamanho da janela do Chrome (`largura,altura`). A conversão medida:

   | Janela (`--window-size`) | Área da página |
   |---|---|
   | 1311,760 | 1280×609 |
   | 1397,919 | 1366×768 |
   | 1951,1111 | 1920×960 |

3. Leia as linhas `MEDIDA` (`pagina+Nv/Nh` = quanto a página rola; `rolaV[...]`/`rolaH[...]` = áreas que rolam por dentro) e
   `ALT` (topo e altura dos seletores pedidos, para achar quem sobra ou se sobrepõe). Página com `+0v/0h` e só a tabela em
   `rolaV` = dentro do padrão.
4. Apague o `.tmp.spec.ts` ao terminar (guarde no scratchpad se for medir de novo); ele nunca entra no commit.

O executor usa `scripts/karma-medida.cjs` (PrimeFlex e PrimeIcons carregados, locale pt-BR registrado pelo spec, PrimeNG com o
preset Lara e a camada `primeng`, como em `app.module.ts`). Sem o PrimeFlex as medidas saem erradas.

