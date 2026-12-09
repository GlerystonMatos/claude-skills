import { readdirSync } from 'node:fs';

const argumentos = process.argv.slice(2);
const opcao = (nome, padrao) => {
    const indice = argumentos.indexOf(`--${nome}`);
    return indice >= 0 ? argumentos[indice + 1] : padrao;
};
const porta = opcao('porta', '8790');
const projeto = opcao('projeto');
const origem = opcao('origem');
const destino = opcao('destino');
const prefixo = opcao('copia', 'MigracaoCopia_');
const referencia = opcao('referencia');
const ignorar = new Set((opcao('ignorar', '') ?? '').split(',').filter(Boolean));
if (!projeto?.startsWith('demo-') || !origem || !destino || !referencia) {
    console.log('Uso: conferir-meio.mjs --porta N --projeto demo-x --origem <coleção> --destino <coleção> --copia <prefixo> --referencia <pasta> [--ignorar a,b]');
    process.exit(2);
}

const base = `http://127.0.0.1:${porta}/v1/projects/${projeto}/databases/(default)/documents`;
async function listar(colecao) {
    const nomes = new Set();
    let pagina = '';
    do {
        const resposta = await (await fetch(`${base}/${colecao}?pageSize=1000&mask.fieldPaths=__nenhum${pagina ? `&pageToken=${pagina}` : ''}`)).json();
        for (const documento of resposta.documents ?? []) nomes.add(documento.name.split('/').pop());
        pagina = resposta.nextPageToken ?? '';
    } while (pagina);
    return nomes;
}

const naOrigem = await listar(origem);
const noDestino = await listar(destino);
const copias = [...naOrigem].filter((nome) => nome.startsWith(prefixo));
const temCopia = (nome) => copias.some((copia) => copia === prefixo + nome || (copia.startsWith(`${prefixo}${nome}.`) && /^\d+$/.test(copia.slice(prefixo.length + nome.length + 1))));
const nomes = readdirSync(referencia).filter((arquivo) => arquivo.endsWith('.json')).map((arquivo) => arquivo.slice(0, -5)).filter((nome) => !ignorar.has(nome));
const semLugar = nomes.filter((nome) => !naOrigem.has(nome) && !noDestino.has(nome) && !temCopia(nome));
console.log(`origem ${naOrigem.size}, destino ${noDestino.size}; documentos sem nenhum lugar: ${semLugar.length}${semLugar.length ? ` (${semLugar.slice(0, 10).join(', ')})` : ''}`);
process.exitCode = semLugar.length ? 1 : 0;
