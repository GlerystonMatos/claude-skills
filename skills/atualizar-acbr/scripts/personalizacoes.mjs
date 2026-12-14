// Acha as personalizações do ACBr da empresa (cópia "tel") comparando-o com o ACBr oficial na revisão em que ele foi
// sincronizado (cópia "oficial", já nessa revisão), e guarda as duas versões de cada arquivo para o merge de 3 vias.
// Uso: node personalizacoes.mjs --oficial <pasta> --tel <pasta> --saida <pasta> [--ignorar <prefixo,...>]
// Saída: <saida>/personalizacoes.json, <saida>/base/<arquivo> (oficial) e <saida>/tel/<arquivo> (empresa).
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join, relative, sep } from 'node:path';

function argumento(nome, padrao) {
    const indice = process.argv.indexOf(`--${nome}`);
    if (indice < 0) return padrao;
    return process.argv[indice + 1];
}

const oficial = argumento('oficial');
const tel = argumento('tel');
const saida = argumento('saida');
const ignorar = (argumento('ignorar', '') || '').split(',').map((item) => item.trim().replace(/\\/g, '/')).filter(Boolean);
if (!oficial || !tel || !saida) {
    console.log('Uso: node personalizacoes.mjs --oficial <pasta> --tel <pasta> --saida <pasta> [--ignorar <prefixo,...>]');
    process.exit(2);
}

function listar(raiz) {
    const arquivos = new Map();
    const pilha = [raiz];
    while (pilha.length) {
        const pasta = pilha.pop();
        for (const item of readdirSync(pasta, { withFileTypes: true })) {
            if (item.name === '.svn' || item.name === '.git') continue;
            const caminho = join(pasta, item.name);
            if (item.isDirectory()) pilha.push(caminho);
            else if (item.isFile()) {
                const relativo = relative(raiz, caminho).split(sep).join('/');
                if (!ignorar.some((prefixo) => relativo.startsWith(prefixo))) arquivos.set(relativo, caminho);
            }
        }
    }
    return arquivos;
}

// Igualdade ignorando só a diferença CRLF/LF (o svn:eol-style muda o final de linha entre as cópias).
function iguais(a, b) {
    const ba = readFileSync(a);
    const bb = readFileSync(b);
    if (ba.equals(bb)) return true;
    const normalizar = (buffer) => buffer.toString('latin1').replace(/\r\n/g, '\n');
    return normalizar(ba) === normalizar(bb);
}

function guardar(origem, destino) {
    mkdirSync(dirname(destino), { recursive: true });
    copyFileSync(origem, destino);
}

const arquivosOficial = listar(oficial);
const arquivosTel = listar(tel);
const personalizacoes = [];

// No Windows o nome não diferencia maiúsculas: "Cep.dart" e "cep.dart" são o mesmo arquivo.
const minusculas = (mapa) => new Map([...mapa.keys()].map((relativo) => [relativo.toLowerCase(), relativo]));
const oficialPorMinusculas = minusculas(arquivosOficial);
const telPorMinusculas = minusculas(arquivosTel);

for (const [relativo, caminhoTel] of arquivosTel) {
    const caminhoOficial = arquivosOficial.get(oficialPorMinusculas.get(relativo.toLowerCase()));
    if (!caminhoOficial) {
        personalizacoes.push({ arquivo: relativo, tipo: 'so-empresa' });
        guardar(caminhoTel, join(saida, 'tel', relativo));
    } else if (!iguais(caminhoOficial, caminhoTel)) {
        personalizacoes.push({ arquivo: relativo, tipo: 'alterado' });
        guardar(caminhoOficial, join(saida, 'base', relativo));
        guardar(caminhoTel, join(saida, 'tel', relativo));
    }
}
for (const relativo of arquivosOficial.keys()) {
    if (!telPorMinusculas.has(relativo.toLowerCase())) personalizacoes.push({ arquivo: relativo, tipo: 'removido-na-empresa' });
}

personalizacoes.sort((a, b) => a.arquivo.localeCompare(b.arquivo));
mkdirSync(saida, { recursive: true });
writeFileSync(join(saida, 'personalizacoes.json'), JSON.stringify(personalizacoes, null, 2));

const contagem = personalizacoes.reduce((total, item) => ({ ...total, [item.tipo]: (total[item.tipo] ?? 0) + 1 }), {});
console.log(`arquivos: oficial ${arquivosOficial.size}, empresa ${arquivosTel.size}`);
console.log(`personalizacoes: ${personalizacoes.length} ${JSON.stringify(contagem)}`);
for (const item of personalizacoes) console.log(`${item.tipo.padEnd(20)} ${item.arquivo}`);
if (!existsSync(join(saida, 'personalizacoes.json'))) process.exit(1);
