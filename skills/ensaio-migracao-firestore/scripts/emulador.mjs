import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, openSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { homedir } from 'node:os';
import { join } from 'node:path';

const MANIFESTO = 'https://dl.google.com/dl/cloudsdk/channels/rapid/components-2.json';
const BASE = 'https://dl.google.com/dl/cloudsdk/channels/rapid/';
const CLASSE = 'com.google.cloud.datastore.emulator.firestore.CloudFirestore';
const [comando, ...resto] = process.argv.slice(2);

function opcao(nome, padrao) {
    const indice = resto.indexOf(`--${nome}`);
    return indice >= 0 ? resto[indice + 1] : padrao;
}

function jar(pasta) {
    return join(pasta, 'emulador', 'platform', 'cloud-firestore-emulator', 'cloud-firestore-emulator.jar');
}

function versaoJava(executavel) {
    const resultado = spawnSync(executavel, ['-version'], { encoding: 'utf8' });
    const texto = `${resultado.stdout ?? ''}${resultado.stderr ?? ''}`;
    const versao = texto.match(/version "(\d+)(?:\.(\d+))?/);
    if (!versao) return 0;
    return versao[1] === '1' ? Number(versao[2]) : Number(versao[1]);
}

function candidatosJava() {
    const exe = process.platform === 'win32' ? 'java.exe' : 'java';
    const lista = [];
    if (process.env.JAVA_HOME) lista.push(join(process.env.JAVA_HOME, 'bin', exe));
    const raizes = process.platform === 'win32'
        ? ['C:/Program Files/Java', 'C:/Program Files/Eclipse Adoptium', 'C:/Program Files/Amazon Corretto', 'C:/Program Files/Microsoft', 'C:/Program Files/Zulu', join(homedir(), '.jdks')]
        : ['/usr/lib/jvm', '/Library/Java/JavaVirtualMachines', join(homedir(), '.jdks')];
    for (const raiz of raizes) {
        if (!existsSync(raiz)) continue;
        for (const item of readdirSync(raiz)) {
            for (const sub of [join(raiz, item, 'bin', exe), join(raiz, item, 'Contents', 'Home', 'bin', exe)]) if (existsSync(sub)) lista.push(sub);
        }
    }
    lista.push(exe);
    return lista;
}

function melhorJava() {
    let melhor = null;
    for (const candidato of candidatosJava()) {
        const versao = versaoJava(candidato);
        if (versao > (melhor?.versao ?? 0)) melhor = { caminho: candidato, versao };
    }
    return melhor;
}

async function preparar(pasta) {
    if (!existsSync(jar(pasta))) {
        mkdirSync(join(pasta, 'emulador'), { recursive: true });
        const manifesto = await (await fetch(MANIFESTO)).json();
        const componente = manifesto.components.find((item) => item.id === 'cloud-firestore-emulator');
        if (!componente) throw new Error('componente cloud-firestore-emulator não encontrado no manifesto');
        const arquivo = join(pasta, 'emulador', 'emulador.tar.gz');
        writeFileSync(arquivo, Buffer.from(await (await fetch(BASE + componente.data.source)).arrayBuffer()));
        const extracao = spawnSync('tar', ['-xzf', 'emulador.tar.gz'], { cwd: join(pasta, 'emulador'), encoding: 'utf8' });
        if (extracao.status !== 0) throw new Error(`falha ao extrair: ${extracao.stderr}`);
        console.log(`emulador ${componente.version.version_string} baixado`);
    } else {
        console.log('emulador já preparado');
    }
    const java = melhorJava();
    if (!java) throw new Error('nenhum Java encontrado');
    writeFileSync(join(pasta, 'emulador', 'java.txt'), java.caminho);
    console.log(`Java ${java.versao}: ${java.caminho}`);
}

async function pronto(porta, segundos) {
    for (let tentativa = 0; tentativa < segundos * 2; tentativa++) {
        try {
            if ((await (await fetch(`http://127.0.0.1:${porta}/`)).text()).includes('Ok')) return true;
        } catch {
            await new Promise((resolver) => setTimeout(resolver, 500));
        }
    }
    return false;
}

async function iniciar(pasta, porta) {
    if (await pronto(porta, 1)) return console.log(`emulador já atende na porta ${porta}`);
    const caminhoJava = existsSync(join(pasta, 'emulador', 'java.txt'))
        ? readFileSync(join(pasta, 'emulador', 'java.txt'), 'utf8').trim()
        : 'java';
    const log = openSync(join(pasta, 'emulador.log'), 'a');
    const processo = spawn(caminhoJava, ['-Xmx6g', '-Duser.language=en', '-cp', jar(pasta), CLASSE, 'start', '--host=127.0.0.1', `--port=${porta}`],
        { detached: true, stdio: ['ignore', log, log] });
    processo.unref();
    if (!(await pronto(porta, 90))) throw new Error(`emulador não respondeu; veja ${join(pasta, 'emulador.log')}`);
    console.log(`emulador pronto em 127.0.0.1:${porta}`);
}

async function limpar(porta, projeto) {
    if (!projeto?.startsWith('demo-')) throw new Error('use um projeto demo-…');
    const resposta = await fetch(`http://127.0.0.1:${porta}/emulator/v1/projects/${projeto}/databases/(default)/documents`, { method: 'DELETE' });
    console.log(resposta.ok ? 'emulador limpo' : `falha ao limpar: HTTP ${resposta.status}`);
}

function parar(porta) {
    const pids = new Set();
    if (process.platform === 'win32') {
        const saida = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout ?? '';
        for (const linha of saida.split(/\r?\n/)) {
            const partes = linha.trim().split(/\s+/);
            if (partes[1]?.endsWith(`:${porta}`) && partes[3] === 'LISTENING') pids.add(partes[4]);
        }
        for (const pid of pids) spawnSync('taskkill', ['/F', '/T', '/PID', pid]);
    } else {
        for (const pid of (spawnSync('lsof', ['-ti', `tcp:${porta}`, '-sTCP:LISTEN'], { encoding: 'utf8' }).stdout ?? '').split(/\s+/).filter(Boolean)) {
            pids.add(pid);
            process.kill(Number(pid), 'SIGTERM');
        }
    }
    console.log(pids.size ? `encerrado o que escutava na porta ${porta}` : `nada escutando na porta ${porta}`);
}

const pasta = resto[0]?.startsWith('--') ? undefined : resto[0];
const porta = opcao('porta', '8790');
try {
    if (comando === 'preparar') await preparar(pasta);
    else if (comando === 'iniciar') await iniciar(pasta, porta);
    else if (comando === 'limpar') await limpar(porta, opcao('projeto'));
    else if (comando === 'parar') parar(porta);
    else {
        console.log('Uso: emulador.mjs preparar <pasta> | iniciar <pasta> --porta N | limpar --porta N --projeto demo-x | parar --porta N');
        process.exitCode = 2;
    }
} catch (erro) {
    console.log(`ERRO: ${erro.message}`);
    process.exitCode = 1;
}
