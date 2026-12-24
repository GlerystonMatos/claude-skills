import { execFileSync, spawn, spawnSync } from 'node:child_process';
import { copyFileSync, existsSync, mkdirSync, openSync, readdirSync, statSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const BANCO = 'narota_api_teste_documentos';
const TOKEN_MESTRE = 'token-mestre-somente-da-api-de-teste';
const PORTA_PADRAO = 3999;
const PASTA_SCRIPTS = dirname(fileURLToPath(import.meta.url));
const PASTA_ROTEIROS = join(PASTA_SCRIPTS, 'roteiros');

function sair(mensagem) {
    console.error(mensagem);
    process.exit(1);
}

function opcao(nome, padrao) {
    const indice = process.argv.indexOf(`--${nome}`);
    return indice > 0 ? process.argv[indice + 1] : padrao;
}

function pastaApi() {
    const candidatos = [process.env.API_V2, process.cwd(), join(process.cwd(), 'api-v2'), join(process.cwd(), '..', 'api-v2')];
    const pasta = candidatos.find(c => c && existsSync(join(c, 'mvnw')) && existsSync(join(c, 'src', 'main', 'resources', 'application-hom.yaml')));
    if (!pasta) sair('Pasta do api-v2 não encontrada: rode a partir dela ou informe API_V2.');
    return resolve(pasta);
}

function maisNova(pai, prefixo) {
    if (!existsSync(pai)) return null;
    const nomes = readdirSync(pai).filter(n => n.startsWith(prefixo)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
    return nomes.length ? join(pai, nomes[0]) : null;
}

function psql() {
    if (process.env.PSQL && existsSync(process.env.PSQL)) return process.env.PSQL;
    const versao = maisNova('C:/Program Files/PostgreSQL', '');
    const caminho = versao && join(versao, 'bin', 'psql.exe');
    if (!caminho || !existsSync(caminho)) sair('psql não encontrado: informe PSQL.');
    return caminho;
}

function exigirSenha() {
    if (!process.env.PGPASSWORD) sair('Defina PGPASSWORD (senha do PostgreSQL local) no ambiente; o valor não é exibido.');
}

function jdk21() {
    if (process.env.JAVA_HOME_21) return process.env.JAVA_HOME_21;
    const jdk = maisNova('C:/Program Files/Eclipse Adoptium', 'jdk-21') ?? maisNova(join(process.env.USERPROFILE ?? '', '.jdks'), 'corretto-21');
    if (!jdk) sair('JDK 21 não encontrado: informe JAVA_HOME_21.');
    return jdk;
}

function pidsNaPorta(porta) {
    const saida = spawnSync('netstat', ['-ano'], { encoding: 'utf8' }).stdout ?? '';
    return [...new Set(saida.split(/\r?\n/)
        .filter(l => /LISTENING/.test(l) && new RegExp(`:${porta}\\s`).test(l))
        .map(l => l.trim().split(/\s+/).pop())
        .filter(p => p && p !== '0'))];
}

function parar(porta) {
    if (Number(porta) === 3000 && !process.argv.includes('--porta-do-usuario')) sair('A porta 3000 é da API do usuário; use outra ou --porta-do-usuario.');
    for (const pid of pidsNaPorta(porta)) {
        spawnSync('taskkill', ['/F', '/T', '/PID', pid], { encoding: 'utf8' });
        console.log(`Processo ${pid} na porta ${porta} encerrado.`);
    }
}

function banco() {
    exigirSenha();
    if (!BANCO.includes('teste')) sair('Recusado: o banco de destino precisa ter "teste" no nome.');
    const executar = (comando) => execFileSync(psql(), ['-h', 'localhost', '-U', 'postgres', '-d', 'postgres', '-w', '-v', 'ON_ERROR_STOP=1', '-c', comando],
        { env: process.env, encoding: 'utf8' });
    executar(`select pg_terminate_backend(pid) from pg_stat_activity where datname = '${BANCO}' and pid <> pg_backend_pid()`);
    executar(`drop database if exists ${BANCO}`);
    executar(`create database ${BANCO}`);
    console.log(`Banco ${BANCO} recriado vazio; o Flyway cria as tabelas quando a API subir.`);
}

function empacotar(scratchpad) {
    const api = pastaApi();
    const javaHome = jdk21();
    const offline = process.argv.includes('--online') ? [] : ['-o'];
    const maven = ['-q', ...offline, 'package', '-DskipTests'];
    const windows = process.platform === 'win32';
    const [executavel, argumentos] = windows ? ['cmd.exe', ['/d', '/s', '/c', `"${join(api, 'mvnw.cmd')}" ${maven.join(' ')}`]] : [join(api, 'mvnw'), maven];
    const resultado = spawnSync(executavel, argumentos, { cwd: api, env: { ...process.env, JAVA_HOME: javaHome }, stdio: 'inherit', windowsVerbatimArguments: windows });
    if (resultado.status !== 0) sair('Falha no build do api-v2.');
    const target = join(api, 'target');
    const jar = readdirSync(target).filter(n => n.endsWith('.jar') && !n.includes('sources'))
        .sort((a, b) => statSync(join(target, b)).mtimeMs - statSync(join(target, a)).mtimeMs)[0];
    if (!jar) sair('Jar não encontrado em target.');
    mkdirSync(scratchpad, { recursive: true });
    copyFileSync(join(target, jar), join(scratchpad, 'api-teste.jar'));
    console.log(`${jar} copiado para ${join(scratchpad, 'api-teste.jar')}.`);
}

async function aguardar(porta, segundos) {
    for (let i = 0; i < segundos; i++) {
        try {
            const resposta = await fetch(`http://localhost:${porta}/token`);
            if (resposta.status > 0) return true;
        } catch {
        }
        await new Promise(r => setTimeout(r, 1000));
    }
    return false;
}

async function api(scratchpad) {
    exigirSenha();
    const porta = Number(opcao('porta', PORTA_PADRAO));
    parar(porta);
    if (!process.argv.includes('--sem-build')) empacotar(scratchpad);
    const jar = join(scratchpad, 'api-teste.jar');
    if (!existsSync(jar)) sair('Jar de teste não encontrado: rode sem --sem-build.');
    const log = join(scratchpad, 'api-teste.log');
    const argumentos = ['-jar', jar,
        '--spring.profiles.active=hom', `--server.port=${porta}`,
        `--spring.datasource.url=jdbc:postgresql://localhost:5432/${BANCO}`,
        '--spring.datasource.username=postgres',
        '--spring.flyway.postgresql.transactional-lock=false',
        '--org.jobrunr.background-job-server.enabled=false', '--org.jobrunr.dashboard.enabled=false',
        '--narota.emissor.url=http://127.0.0.1:3998/', '--narota.emissor.url-documentos=http://127.0.0.1:3998/',
        '--narota.integracoes.rodobank.habilitada=false',
        `--narota.seguranca.token-mestre=${TOKEN_MESTRE}`,
        '--narota.seguranca.credenciais-chave=chave-das-credenciais-da-api-de-teste', '--narota.emissor.chave-api=chave-do-emissor-da-api-de-teste',
        '--logging.level.net.ttddyy.dsproxy.listener=WARN'];
    const filho = spawn(join(jdk21(), 'bin', 'java'), argumentos, {
        cwd: scratchpad, detached: true, windowsHide: true,
        env: { ...process.env, SPRING_DATASOURCE_PASSWORD: process.env.PGPASSWORD },
        stdio: ['ignore', openSync(log, 'w'), openSync(log, 'a')]
    });
    filho.unref();
    if (!await aguardar(porta, 240)) sair(`A API não respondeu na porta ${porta}; veja ${log}.`);
    console.log(`API de teste em http://localhost:${porta} (banco ${BANCO}); log em ${log}.`);
}

function roteiros() {
    exigirSenha();
    const filtro = opcao('filtro', '');
    const url = opcao('api', `http://localhost:${PORTA_PADRAO}`);
    const arquivos = readdirSync(PASTA_ROTEIROS).filter(n => n.endsWith('.mjs') && n.includes(filtro)).sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
    const env = { ...process.env, API: url, PSQL: psql(), API_V2: pastaApi(), TOKEN_MESTRE };
    let ok = 0, falhas = 0;
    for (const arquivo of arquivos) {
        console.log(`\n== ${arquivo}`);
        const r = spawnSync(process.execPath, [join(PASTA_ROTEIROS, arquivo)], { env, encoding: 'utf8' });
        process.stdout.write(r.stdout ?? '');
        process.stderr.write(r.stderr ?? '');
        const m = (r.stdout ?? '').match(/Resultado: (\d+) ok, (\d+) falha/);
        ok += m ? Number(m[1]) : 0;
        falhas += m ? Number(m[2]) : 1;
    }
    console.log(`\nTotal: ${ok} ok, ${falhas} falha(s) em ${arquivos.length} roteiro(s).`);
    return falhas;
}

async function completo(scratchpad) {
    banco();
    await api(scratchpad);
    const falhas = roteiros();
    if (!process.argv.includes('--manter')) parar(Number(opcao('porta', PORTA_PADRAO)));
    process.exit(falhas ? 1 : 0);
}

const [comando, argumento] = process.argv.slice(2);
if (comando === 'banco') banco();
else if (comando === 'api') await api(resolve(argumento ?? sair('Informe a pasta do scratchpad.')));
else if (comando === 'roteiros') process.exit(roteiros() ? 1 : 0);
else if (comando === 'completo') await completo(resolve(argumento ?? sair('Informe a pasta do scratchpad.')));
else if (comando === 'parar') parar(argumento ?? PORTA_PADRAO);
else sair('Uso: ambiente.mjs banco | api <scratchpad> [--porta 3999] [--sem-build] [--online] | roteiros [--filtro fase4] [--api url] | parar [porta] | completo <scratchpad> [--sem-build] [--filtro fase4] [--manter]');
