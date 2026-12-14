// Compara, arquivo a arquivo, os campos (folhas e atributos) de duas pastas de XML: a montada pelo sistema e a regenerada pelo ACBr.
// Uso: node comparar-xml.mjs <pasta_original> <pasta_regenerada> [--ignorar <regex>]... [--sem-acentos]
//   --ignorar     caminho=valor que casar com a regex não é listado (pode repetir). Ex.: --ignorar "/cDV=" --ignorar "ICMSUFFim/.*=0\.00$"
//   --sem-acentos compara os valores sem acento (o ACBr tira os acentos ao gerar o XML), para sobrar só o que mudou de verdade.
// Saída: "=== arquivo: igual" ou a lista de "- caminho=valor" (sumiu ou mudou) e "+ caminho=valor" (apareceu ou mudou).
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const argumentos = process.argv.slice(2);
const posicionais = [];
const ignorar = [];
let semAcentos = false;
for (let i = 0; i < argumentos.length; i++) {
    if (argumentos[i] === '--ignorar') ignorar.push(new RegExp(argumentos[++i]));
    else if (argumentos[i] === '--sem-acentos') semAcentos = true;
    else posicionais.push(argumentos[i]);
}
if (posicionais.length !== 2) {
    console.log('Uso: node comparar-xml.mjs <pasta_original> <pasta_regenerada> [--ignorar <regex>]... [--sem-acentos]');
    process.exit(2);
}
const [pastaA, pastaB] = posicionais;

const entidades = { lt: '<', gt: '>', amp: '&', quot: '"', apos: "'" };
const decodificar = (texto) => texto.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (todo, nome) => {
    if (nome[0] === '#') return String.fromCodePoint(nome[1].toLowerCase() === 'x' ? parseInt(nome.slice(2), 16) : parseInt(nome.slice(1), 10));
    return entidades[nome] ?? todo;
});
const normalizar = (valor) => {
    const limpo = decodificar(valor).trim().replace(/\s+/g, ' ');
    return semAcentos ? limpo.normalize('NFD').replace(/[̀-ͯ]/g, '') : limpo;
};
const local = (nome) => nome.replace(/^[^:]+:/, '');

// Lê o XML e devolve "caminho=valor" de cada elemento sem filhos e de cada atributo (fora xmlns). A assinatura fica de fora.
function campos(xml) {
    const resultado = [];
    const pilha = [];
    const texto = xml.replace(/<\?[\s\S]*?\?>/g, '').replace(/<!--[\s\S]*?-->/g, '')
        .replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, (_, conteudo) => conteudo.replace(/&/g, '&amp;').replace(/</g, '&lt;'));
    const regex = /<(\/?)([^\s/>]+)([^>]*?)(\/?)>|([^<]+)/g;
    let m;
    while ((m = regex.exec(texto))) {
        if (m[5] !== undefined) {
            if (pilha.length && m[5].trim()) pilha[pilha.length - 1].texto += m[5];
            continue;
        }
        const [, fecha, nomeBruto, atributos, autoFecha] = m;
        const nome = local(nomeBruto);
        if (fecha) {
            const atual = pilha.pop();
            if (!atual.temFilho && !atual.ignorado) resultado.push(`${atual.caminho}=${normalizar(atual.texto)}`);
            continue;
        }
        const pai = pilha[pilha.length - 1];
        if (pai) pai.temFilho = true;
        const caminho = pai ? `${pai.caminho}/${nome}` : nome;
        const ignorado = (pai && pai.ignorado) || nome === 'Signature';
        if (!ignorado) {
            for (const a of atributos.matchAll(/([^\s=]+)\s*=\s*("([^"]*)"|'([^']*)')/g)) {
                if (a[1] === 'xmlns' || a[1].startsWith('xmlns:')) continue;
                resultado.push(`${caminho}@${local(a[1])}=${normalizar(a[3] ?? a[4])}`);
            }
        }
        const elemento = { caminho, texto: '', temFilho: false, ignorado };
        if (autoFecha) {
            if (!ignorado) resultado.push(`${caminho}=`);
        } else {
            pilha.push(elemento);
        }
    }
    return resultado;
}

// Diferença de multiconjuntos: campos repetidos (vários det, infNFe...) contam pela quantidade.
function diferenca(a, b) {
    const contagem = new Map();
    for (const x of b) contagem.set(x, (contagem.get(x) ?? 0) + 1);
    const sobra = [];
    for (const x of a) {
        const n = contagem.get(x) ?? 0;
        if (n > 0) contagem.set(x, n - 1);
        else sobra.push(x);
    }
    return sobra;
}

const filtrar = (lista) => lista.filter((x) => !ignorar.some((r) => r.test(x)));
let comDiferenca = 0;
const arquivos = readdirSync(pastaA).filter((f) => f.toLowerCase().endsWith('.xml')).sort();
for (const arquivo of arquivos) {
    const outro = join(pastaB, arquivo);
    if (!existsSync(outro)) {
        console.log(`=== ${arquivo}: sem arquivo regenerado (o ACBr deu erro?)`);
        comDiferenca++;
        continue;
    }
    const a = campos(readFileSync(join(pastaA, arquivo), 'utf8'));
    const b = campos(readFileSync(outro, 'utf8'));
    const sumiu = filtrar(diferenca(a, b));
    const apareceu = filtrar(diferenca(b, a));
    if (sumiu.length + apareceu.length === 0) {
        console.log(`=== ${arquivo}: igual`);
        continue;
    }
    comDiferenca++;
    console.log(`=== ${arquivo}: ${sumiu.length} sumiu/mudou, ${apareceu.length} apareceu/mudou`);
    for (const x of sumiu) console.log(`   - ${x}`);
    for (const x of apareceu) console.log(`   + ${x}`);
}
console.log(`\nTotal: ${arquivos.length} arquivo(s), ${comDiferenca} com diferença.`);
process.exit(comDiferenca > 0 ? 1 : 0);
