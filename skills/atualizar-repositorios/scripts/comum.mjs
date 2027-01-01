import { spawn } from 'node:child_process';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { basename, dirname, join, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

export const CENTRAL = resolve(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
const NIVEIS = 3;
const LIMITE_FETCH = 180_000;
const AMBIENTE = {
    ...process.env,
    GIT_TERMINAL_PROMPT: '0',
    GCM_INTERACTIVE: 'never',
    // O Git Bash define uma janela de senha que prenderia a rotina.
    GIT_ASKPASS: '',
    SSH_ASKPASS: '',
    GIT_SSH_COMMAND: process.env.GIT_SSH_COMMAND ?? 'ssh -o BatchMode=yes -o ConnectTimeout=15 -o ServerAliveInterval=15',
    // Servidor HTTP parado por 120 s derruba a conexão; menos que isso corta o de repositório grande, que demora a começar a enviar.
    GIT_CONFIG_COUNT: '2',
    GIT_CONFIG_KEY_0: 'http.lowSpeedLimit',
    GIT_CONFIG_VALUE_0: '1',
    GIT_CONFIG_KEY_1: 'http.lowSpeedTime',
    GIT_CONFIG_VALUE_1: '120',
};

export function opcao(nome) {
    const posicao = process.argv.indexOf(`--${nome}`);
    return posicao < 0 ? undefined : process.argv[posicao + 1];
}

export function pastaDosProjetos() {
    const guardada = join(CENTRAL, '.pasta-projetos');
    return existsSync(guardada) ? readFileSync(guardada, 'utf8').replace(/^\uFEFF/, '').trim() : 'C:\\Projetos';
}

export function acharRepositorios(pasta, nivel = 1) {
    return readdirSync(pasta, { withFileTypes: true })
        .filter((item) => item.isDirectory() && item.name !== 'node_modules' && item.name !== '.git')
        .flatMap((item) => {
            const caminho = join(pasta, item.name);
            if (existsSync(join(caminho, '.git'))) return [caminho];
            try {
                return nivel < NIVEIS ? acharRepositorios(caminho, nivel + 1) : [];
            } catch {
                return [];
            }
        });
}

// Linhas "Chave: valores" ou "Chave (pasta): valores"; a da pasta prevalece, para clones do mesmo repositório.
export function lerConfiguracao(arquivo, pasta) {
    if (!existsSync(arquivo)) return null;
    const texto = readFileSync(arquivo, 'utf8');
    const lista = (chave) => {
        const linhas = [...texto.matchAll(new RegExp(`^${chave}(?: \\(([^)]+)\\))?:[ \\t]*(.*)$`, 'gm'))];
        const linha = linhas.find((l) => l[1]?.toLowerCase() === pasta.toLowerCase()) ?? linhas.find((l) => !l[1]);
        return (linha?.[2] ?? '').split(',').map((valor) => valor.trim()).filter(Boolean);
    };
    return {
        ignorar: lista('Atualizar')[0] === 'não',
        branches: [...new Set([...lista('Principais'), ...lista('Da máquina')])],
        checkout: lista('Checkout')[0],
        aliases: lista('Aliases'),
        processo: lista('Processo')[0],
    };
}

// No Windows, matar só o git deixa vivo o git-remote-https, que segura a saída aberta.
function encerrar(processo) {
    if (process.platform === 'win32') spawn('taskkill', ['/PID', String(processo.pid), '/T', '/F'], { stdio: 'ignore' });
    else processo.kill('SIGKILL');
}

export function criarGit(pasta) {
    const executar = (argumentos, limite) => new Promise((resolver) => {
        const processo = spawn('git', ['-C', pasta, ...argumentos], { env: AMBIENTE, stdio: ['ignore', 'pipe', 'pipe'], windowsHide: true });
        let saida = '';
        let erro = '';
        let relogio;
        const terminar = (ok, mensagem = erro) => {
            clearTimeout(relogio);
            resolver({ ok, saida: saida.trim(), erro: mensagem.trim() });
        };
        processo.stdout.setEncoding('utf8').on('data', (parte) => { saida += parte; });
        processo.stderr.setEncoding('utf8').on('data', (parte) => { erro += parte; });
        processo.on('error', (falha) => terminar(false, falha.message));
        processo.on('close', (codigo) => terminar(codigo === 0));
        if (limite) {
            relogio = setTimeout(() => {
                encerrar(processo);
                terminar(false, `sem resposta em ${limite / 1000} s`);
            }, limite);
        }
    });
    const rodar = (...argumentos) => executar(argumentos);
    const buscar = () => executar(['fetch', '--prune', '--quiet', 'origin'], LIMITE_FETCH);
    const existe = async (ref) => (await rodar('show-ref', '--verify', '--quiet', ref)).ok;
    return { rodar, buscar, existe };
}

export const curto = (hash) => hash.slice(0, 8);
export const primeiraLinha = (texto) => texto.split(/\r?\n/).find((linha) => /fatal|error|not found/i.test(linha)) ?? texto.split(/\r?\n/)[0];

export async function emAndamento({ rodar }) {
    for (const nome of ['rebase-merge', 'rebase-apply', 'MERGE_HEAD', 'CHERRY_PICK_HEAD']) {
        const caminho = (await rodar('rev-parse', '--path-format=absolute', '--git-path', nome)).saida;
        if (caminho && existsSync(caminho)) return true;
    }
    return false;
}

export async function nomeDoRepositorio({ rodar }, pasta) {
    const origem = (await rodar('remote', 'get-url', 'origin')).saida;
    return { origem, repo: basename((origem || pasta).replace(/\/+$/, '')).replace(/\.git$/, '') };
}

export const caminhoRelativo = (raiz, pasta) => relative(raiz, pasta).replaceAll('\\', '/');

export function escolherRepositorios(raiz, nomes) {
    const procurados = nomes?.split(',').map((nome) => nome.trim().toLowerCase());
    return acharRepositorios(raiz).filter((pasta) => !procurados
        || procurados.includes(basename(pasta).toLowerCase()) || procurados.includes(caminhoRelativo(raiz, pasta).toLowerCase()));
}

export async function alteracoesSemCommit({ rodar }) {
    const { ok, saida, erro } = await rodar('status', '--porcelain');
    if (!ok) throw new Error(`git status falhou: ${primeiraLinha(erro)}`);
    return saida.split(/\r?\n/).filter(Boolean).length;
}
