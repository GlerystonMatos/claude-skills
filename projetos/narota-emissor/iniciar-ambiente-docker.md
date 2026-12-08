Palavra: narota

# Iniciar ambiente Docker — NaRota Emissor

Configuração lida pela skill global `iniciar-ambiente-docker`: sem argumento, remove e reconstrói as imagens com "narota" no nome
(`narota/emissor` e `narota/documentos`).

- A palavra também pega a imagem `narota/lazarus` do `emissor-lazarus`. Com o container do Lazarus de pé, o `rmi` recusa essa imagem
  e o fluxo segue; para subir os dois do zero, rode aqui primeiro e depois no `emissor-lazarus`.
- O compose lê o `.env.local` (fora do git) e monta `../arquivos`, onde precisa estar o `certificado.pfx` do Kestrel (senha `1234`).
  Sem um ou outro, avise e pare antes de subir.
