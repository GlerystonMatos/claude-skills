Palavra: lazarus

# Iniciar ambiente Docker — Emissor Lazarus

Configuração lida pela skill global `iniciar-ambiente-docker`: sem argumento, remove e reconstrói as imagens com "lazarus" no nome
(`narota/lazarus`).

- O compose exige `NAROTA_LAZARUS_CHAVE` no `.env` (fora do git), igual à `Integracoes__ChaveEmissorExterno` do `narota-emissor`. Sem
  ela, avise e pare antes de subir.
- Ao subir também o `narota-emissor`, suba aqui depois dele: a palavra `narota` de lá também pega a imagem deste projeto.
