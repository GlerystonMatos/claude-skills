import fs from 'node:fs';

// Troca trechos de um arquivo ANSI (Windows-1252) sem converter a codificação e mantendo o final de linha de cada trecho.
// Uso: node editar-ansi.mjs <arquivo> <edicoes.json>
// edicoes.json: [{ "old": "texto atual", "new": "texto novo" }, ...], em UTF-8, com \n nas quebras de linha.
// Cada "old" precisa aparecer uma única vez no arquivo (com CRLF ou LF); se alguma edição falhar, nada é gravado.

const [, , caminhoArquivo, caminhoEdicoes] = process.argv;

if (!caminhoArquivo || !caminhoEdicoes) {
  console.error('Uso: node editar-ansi.mjs <arquivo> <edicoes.json>');
  process.exit(2);
}

const edicoes = JSON.parse(fs.readFileSync(caminhoEdicoes, 'utf8'));
let texto = fs.readFileSync(caminhoArquivo, 'latin1');

function garantirAnsi(valor, posicao) {
  for (const caractere of valor) {
    if (caractere.charCodeAt(0) > 255)
      throw new Error(`Edição ${posicao}: caractere fora do ANSI: ${caractere}`);
  }
}

function contarOcorrencias(onde, trecho) {
  let quantidade = 0;
  let indice = onde.indexOf(trecho);
  while (indice !== -1) {
    quantidade++;
    indice = onde.indexOf(trecho, indice + trecho.length);
  }
  return quantidade;
}

edicoes.forEach((edicao, indice) => {
  const posicao = indice + 1;
  garantirAnsi(edicao.old, posicao);
  garantirAnsi(edicao.new, posicao);
  const candidatos = [
    { old: edicao.old.replace(/\r?\n/g, '\r\n'), new: edicao.new.replace(/\r?\n/g, '\r\n') },
    { old: edicao.old.replace(/\r\n/g, '\n'), new: edicao.new.replace(/\r\n/g, '\n') },
  ];
  const escolhido = candidatos.find((candidato) => contarOcorrencias(texto, candidato.old) === 1);
  if (!escolhido) {
    const quantidades = candidatos.map((candidato) => contarOcorrencias(texto, candidato.old));
    throw new Error(`Edição ${posicao}: trecho encontrado ${quantidades.join('/')} vez(es) (CRLF/LF); precisa ser 1`);
  }
  texto = texto.replace(escolhido.old, () => escolhido.new);
});

fs.writeFileSync(caminhoArquivo, texto, 'latin1');
console.log(`${edicoes.length} edição(ões) aplicada(s) em ${caminhoArquivo}`);
