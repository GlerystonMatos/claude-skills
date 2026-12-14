// Reaplica no ACBr da empresa (já com o oficial novo colado por cima) as personalizações achadas por personalizacoes.mjs.
// Alterado: merge de 3 vias (git merge-file) entre o oficial novo, o oficial da base e a versão da empresa, com o final de linha
// do oficial novo. Só da empresa: volta o arquivo. Removido na empresa: apaga de novo.
// Uso: node reaplicar.mjs --tel <pasta do ACBr da empresa> --personalizacoes <pasta de saída do personalizacoes.mjs>
// Grava <personalizacoes>/reaplicacao.json. Sai com 1 se sobrou conflito ou decisão.
import { spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';

function argumento(nome) {
    const indice = process.argv.indexOf(`--${nome}`);
    return indice < 0 ? undefined : process.argv[indice + 1];
}

const tel = argumento('tel');
const pasta = argumento('personalizacoes');
if (!tel || !pasta) {
    console.log('Uso: node reaplicar.mjs --tel <pasta> --personalizacoes <pasta>');
    process.exit(2);
}

const ler = (caminho) => readFileSync(caminho).toString('latin1');
const lf = (texto) => texto.replace(/\r\n/g, '\n');
const comFinal = (texto, crlf) => (crlf ? lf(texto).replace(/\n/g, '\r\n') : lf(texto));

// Pasta que só existia para o arquivo removido não pode sobrar vazia (o svn a mostraria como nova).
// Conta como vazia a pasta sem nenhum arquivo, mesmo com subpastas vazias (bin\Debug, obj\Debug\TempPE...).
function semArquivos(pasta) {
    return readdirSync(pasta, { withFileTypes: true }).every((item) => item.isDirectory() && semArquivos(join(pasta, item.name)));
}

function apagarPastasVazias(pasta) {
    const raiz = resolve(tel);
    let atual = resolve(pasta);
    while (atual.startsWith(raiz) && atual !== raiz && existsSync(atual) && semArquivos(atual)) {
        rmSync(atual, { recursive: true });
        atual = dirname(atual);
    }
}

const personalizacoes = JSON.parse(readFileSync(join(pasta, 'personalizacoes.json'), 'utf8'));
const temporaria = join(pasta, 'merge');
mkdirSync(temporaria, { recursive: true });
const resultado = [];

for (const { arquivo, tipo } of personalizacoes) {
    const atual = join(tel, arquivo);
    const daEmpresa = join(pasta, 'tel', arquivo);
    const daBase = join(pasta, 'base', arquivo);
    let situacao;

    if (tipo === 'removido-na-empresa') {
        if (existsSync(atual)) {
            rmSync(atual);
            apagarPastasVazias(dirname(atual));
            situacao = 'removido-de-novo';
        } else situacao = 'removido-no-oficial';
    } else if (tipo === 'so-empresa') {
        if (!existsSync(atual)) {
            mkdirSync(dirname(atual), { recursive: true });
            copyFileSync(daEmpresa, atual);
            situacao = 'restaurado';
        } else if (lf(ler(atual)) === lf(ler(daEmpresa))) situacao = 'incorporado-pelo-oficial';
        else situacao = 'decidir:oficial-criou-arquivo-com-o-mesmo-nome';
    } else if (!existsSync(atual)) {
        situacao = 'decidir:oficial-removeu-o-arquivo';
    } else {
        const novo = ler(atual);
        const crlf = novo.includes('\r\n');
        const empresa = comFinal(ler(daEmpresa), crlf);
        const base = comFinal(ler(daBase), crlf);
        if (lf(novo) === lf(empresa)) situacao = 'incorporado-pelo-oficial';
        else if (lf(novo) === lf(base)) {
            writeFileSync(atual, Buffer.from(empresa, 'latin1'));
            situacao = 'aplicado';
        } else {
            const [a, b, c] = ['novo', 'base', 'empresa'].map((nome) => join(temporaria, `${nome}.tmp`));
            writeFileSync(a, Buffer.from(novo, 'latin1'));
            writeFileSync(b, Buffer.from(base, 'latin1'));
            writeFileSync(c, Buffer.from(empresa, 'latin1'));
            const merge = spawnSync('git', ['merge-file', '-p', '-L', 'oficial-novo', '-L', 'oficial-base', '-L', 'empresa', a, b, c]);
            if (merge.status === null || merge.status < 0) situacao = `decidir:merge-falhou ${merge.stderr}`;
            else {
                writeFileSync(atual, merge.stdout);
                situacao = merge.status === 0 ? 'mesclado' : `conflito:${merge.status}`;
            }
        }
    }
    resultado.push({ arquivo, tipo, situacao });
    console.log(`${situacao.padEnd(32)} ${arquivo}`);
}

rmSync(temporaria, { recursive: true, force: true });
writeFileSync(join(pasta, 'reaplicacao.json'), JSON.stringify(resultado, null, 2));
const pendentes = resultado.filter((item) => /^(conflito|decidir)/.test(item.situacao));
console.log(`\nreaplicadas: ${resultado.length - pendentes.length}, pendentes (conflito/decisão): ${pendentes.length}`);
process.exit(pendentes.length ? 1 : 0);
