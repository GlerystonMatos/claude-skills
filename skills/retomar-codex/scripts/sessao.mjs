import { closeSync, existsSync, openSync, readFileSync, readSync, readdirSync, statSync } from 'node:fs';
import { homedir } from 'node:os';
import { join, resolve } from 'node:path';

const argumentos = process.argv.slice(2);
const opcao = (nome, padrao) => {
    const posicao = argumentos.indexOf(`--${nome}`);
    return posicao >= 0 ? argumentos[posicao + 1] : padrao;
};
const comando = argumentos[0];
const raiz = join(opcao('codex', process.env.CODEX_HOME ?? join(homedir(), '.codex')), 'sessions');
const limite = Number(opcao('limite', 1800));

const cortar = (texto, maximo = limite) => (texto.length > maximo ? `${texto.slice(0, maximo)} …[+${texto.length - maximo}]` : texto);
const ocultar = (texto) => texto
    .replace(/((?:senha|password|passwd|secret|token|api[_-]?key|authorization|certificado)["']?\s*[:=]\s*["']?)[^\s"',;]+/gi, '$1***')
    .replace(/\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g, '***')
    .replace(/[A-Za-z0-9+/=]{200,}/g, '<base64>');
const normalizar = (pasta) => resolve(pasta).replace(/[\\/]+$/, '').toLowerCase();

function primeiraLinha(arquivo) {
    const descritor = openSync(arquivo, 'r');
    const partes = [];
    try {
        for (;;) {
            const bloco = Buffer.alloc(65536);
            const lidos = readSync(descritor, bloco, 0, bloco.length, null);
            if (!lidos) break;
            const fim = bloco.subarray(0, lidos).indexOf(10);
            partes.push(bloco.subarray(0, fim >= 0 ? fim : lidos));
            if (fim >= 0) break;
        }
    } finally {
        closeSync(descritor);
    }
    return Buffer.concat(partes).toString('utf8');
}

function ler(linha) {
    try {
        return JSON.parse(linha);
    } catch {
        return null;
    }
}

function* registros(arquivo) {
    for (const linha of readFileSync(arquivo, 'utf8').split('\n')) {
        const registro = linha && ler(linha);
        if (registro) yield registro;
    }
}

const textoDe = (item) => (item.content ?? []).map((parte) => parte.text ?? `[${parte.type}]`).join('');

function mensagem(registro) {
    const dados = registro.payload ?? {};
    if (registro.type !== 'event_msg') return null;
    if (dados.type === 'user_message') return { autor: 'USUARIO', texto: dados.message ?? '' };
    if (dados.type === 'agent_message') return { autor: 'CODEX', texto: dados.message ?? '' };
    if (dados.type !== 'item_completed') return null;
    if (dados.item?.type === 'UserMessage') return { autor: 'USUARIO', texto: textoDe(dados.item) };
    if (dados.item?.type === 'AgentMessage') return { autor: 'CODEX', texto: textoDe(dados.item) };
    return null;
}

function listar() {
    const pasta = opcao('pasta');
    const maximo = Number(opcao('maximo', 10));
    const sessoes = readdirSync(raiz, { recursive: true })
        .filter((nome) => nome.endsWith('.jsonl'))
        .map((nome) => ({ arquivo: join(raiz, nome), dados: ler(primeiraLinha(join(raiz, nome)))?.payload }))
        // sessão com source.subagent é o revisor automático ou um subagente, não o pedido do usuário
        .filter(({ dados }) => dados && !dados.source?.subagent)
        .filter(({ dados }) => !pasta || normalizar(dados.cwd ?? '').startsWith(normalizar(pasta)));
    const comFim = sessoes.map(({ arquivo, dados }) => {
        const estado = { arquivo, cwd: dados.cwd, ultimo: '', pedido: '', fim: 'sem término registrado' };
        for (const registro of registros(arquivo)) {
            // a data do arquivo no Windows fica parada enquanto o Codex o mantém aberto; vale o último registro
            if (registro.timestamp) estado.ultimo = registro.timestamp;
            const lida = mensagem(registro);
            if (lida?.autor === 'USUARIO') estado.pedido = lida.texto;
            const tipo = registro.payload?.type;
            if (tipo === 'task_started') estado.fim = 'interrompida no meio';
            if (tipo === 'turn_aborted') estado.fim = 'abortada';
            if (tipo === 'task_complete') estado.fim = registro.payload.error ? `erro: ${registro.payload.error.codex_error_info ?? 'desconhecido'}` : 'concluída';
        }
        return estado;
    });
    comFim.sort((a, b) => b.ultimo.localeCompare(a.ultimo));
    for (const s of comFim.slice(0, maximo)) {
        console.log(`${s.ultimo ? new Date(s.ultimo).toLocaleString('pt-BR') : '?'} | ${s.fim} | ${s.cwd}\n  último pedido: ${cortar(ocultar(s.pedido).replace(/\s+/g, ' '), 160)}\n  ${s.arquivo}`);
    }
    if (!comFim.length) console.log('Nenhuma sessão do Codex encontrada.');
}

function mostrar(arquivo) {
    let anterior = '';
    for (const registro of registros(arquivo)) {
        const hora = registro.timestamp ? new Date(registro.timestamp).toLocaleString('pt-BR') : '?';
        const lida = mensagem(registro);
        if (lida) {
            const chave = `${lida.autor}${lida.texto}`;
            if (chave !== anterior) console.log(`\n[${hora}] ${lida.autor}: ${cortar(ocultar(lida.texto))}`);
            anterior = chave;
        } else if (registro.payload?.type === 'task_complete' && registro.payload.error) {
            console.log(`\n[${hora}] PAROU: ${registro.payload.error.message}`);
        } else if (registro.payload?.type === 'turn_aborted') {
            console.log(`\n[${hora}] ABORTADA`);
        }
    }
}

function acoes(arquivo) {
    const todas = [];
    for (const registro of registros(arquivo)) {
        const dados = registro.payload ?? {};
        if (registro.type !== 'response_item') continue;
        const hora = registro.timestamp ? new Date(registro.timestamp).toLocaleString('pt-BR') : '?';
        if (/_call$/.test(dados.type)) todas.push(`[${hora}] AÇÃO ${dados.name ?? dados.type}: ${cortar(ocultar(String(dados.arguments ?? dados.input ?? JSON.stringify(dados.action ?? ''))))}`);
        else if (/_call_output$/.test(dados.type)) todas.push(`  RESULTADO: ${cortar(ocultar(typeof dados.output === 'string' ? dados.output : JSON.stringify(dados.output)))}`);
    }
    console.log(todas.slice(-Number(opcao('ultimas', 12))).join('\n'));
}

if (!existsSync(raiz)) {
    console.error(`Pasta de sessões não encontrada: ${raiz}`);
    process.exit(2);
}
const arquivo = argumentos[1];
if (comando === 'listar') listar();
else if (['mostrar', 'acoes'].includes(comando) && arquivo && existsSync(arquivo)) (comando === 'mostrar' ? mostrar : acoes)(arquivo);
else {
    console.error('Uso: sessao.mjs listar [--pasta <pasta>] [--maximo 10] | mostrar <arquivo> [--limite 1800] | acoes <arquivo> [--ultimas 12]');
    process.exit(2);
}
