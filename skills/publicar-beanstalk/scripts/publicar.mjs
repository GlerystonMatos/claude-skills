import { spawn, spawnSync } from 'node:child_process';
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs';
import { request as pedirHttp } from 'node:http';
import { request as pedirHttps } from 'node:https';
import { tmpdir } from 'node:os';
import { basename, join, relative } from 'node:path';
import { crc32, deflateRawSync } from 'node:zlib';

const AJUDA = `Uso (na raiz do projeto):
  node publicar.mjs pacote   --app <aplicacao> --ambiente <ambiente> --ref <origin/branch> --projeto <x.csproj> --versao <rotulo>
                             --saida <pasta> [--exige "arquivo=texto"]... [--env CHAVE=VALOR]... [--esperadas "<regex dos arquivos que podem mudar>"]
  node publicar.mjs publicar --app <aplicacao> --ambiente <ambiente> --versao <rotulo> --saida <pasta> --confirmo <ambiente>
                             [--url <endereco de saude>] [--descricao <texto>]
Comuns: --profile <perfil aws> --regiao <regiao>`;

const [comando, ...resto] = process.argv.slice(2);
const op = { exige: [], env: [] };
for (let i = 0; i < resto.length; i++) {
    const nome = resto[i].replace(/^--/, '');
    if (Array.isArray(op[nome])) op[nome].push(resto[++i]);
    else op[nome] = resto[++i];
}

function parar(mensagem) {
    console.log(`PAROU: ${mensagem}`);
    process.exit(1);
}

function exigir(...nomes) {
    const faltam = nomes.filter((nome) => !op[nome]);
    if (faltam.length) parar(`faltam as opções ${faltam.map((nome) => `--${nome}`).join(', ')}\n${AJUDA}`);
}

function rodar(programa, argumentos, opcoes = {}) {
    const r = spawnSync(programa, argumentos, { encoding: 'utf8', maxBuffer: 1 << 28, ...opcoes });
    if (r.status !== 0) parar(`${programa} ${argumentos.slice(0, 3).join(' ')} falhou\n${(r.stderr || '') + (r.stdout || '').slice(-3000)}`);
    return r.stdout.trim();
}

const ambienteAws = { ...process.env, PYTHONUTF8: '1', PYTHONIOENCODING: 'utf-8' };
if (op.profile) ambienteAws.AWS_PROFILE = op.profile;
if (op.regiao) ambienteAws.AWS_REGION = op.regiao;
const aws = (...a) => rodar('aws', a, { env: ambienteAws });
const awsJson = (...a) => JSON.parse(aws(...a, '--output', 'json'));
const esperar = (ms) => new Promise((ok) => setTimeout(ok, ms));

// Só lê o status: o endereço do Beanstalk responde com o certificado do domínio do cliente, então o nome não confere.
function consultar(endereco) {
    return new Promise((ok) => {
        const pedir = endereco.startsWith('https:') ? pedirHttps : pedirHttp;
        const pedido = pedir(endereco, { rejectUnauthorized: false, timeout: 6000, agent: false }, (resposta) => {
            resposta.resume();
            ok(resposta.statusCode);
        });
        pedido.on('timeout', () => pedido.destroy());
        pedido.on('error', () => ok(0));
        pedido.end();
    });
}

function estado() {
    const e = awsJson('elasticbeanstalk', 'describe-environments', '--application-name', op.app, '--environment-names', op.ambiente, '--no-include-deleted').Environments[0];
    if (!e) parar(`ambiente ${op.ambiente} não existe na aplicação ${op.app}`);
    return e;
}

function pacoteDaVersao(versao) {
    const v = awsJson('elasticbeanstalk', 'describe-application-versions', '--application-name', op.app, '--version-labels', versao).ApplicationVersions[0];
    return v?.SourceBundle;
}

function arquivosDoZip(buffer, base, tamanho) {
    const fim = buffer.lastIndexOf(Buffer.from([0x50, 0x4b, 5, 6]));
    if (fim < 0) parar('zip sem índice');
    const total = buffer.readUInt16LE(fim + 10);
    let p = buffer.readUInt32LE(fim + 16) - base;
    if (p < 0) return null;
    const nomes = [];
    for (let i = 0; i < total; i++) {
        const n = buffer.readUInt16LE(p + 28);
        nomes.push(buffer.toString('utf8', p + 46, p + 46 + n).replaceAll('\\', '/'));
        p += 46 + n + buffer.readUInt16LE(p + 30) + buffer.readUInt16LE(p + 32);
    }
    return nomes.filter((nome) => !nome.endsWith('/'));
}

function arquivosNoAr(origem, pasta) {
    const chave = ['--bucket', origem.S3Bucket, '--key', origem.S3Key];
    const tamanho = awsJson('s3api', 'head-object', ...chave).ContentLength;
    const parte = join(pasta, 'indice.bin');
    for (const janela of [1 << 20, 1 << 23, tamanho]) {
        const inicio = Math.max(0, tamanho - janela);
        aws('s3api', 'get-object', ...chave, '--range', `bytes=${inicio}-${tamanho - 1}`, parte);
        const nomes = arquivosDoZip(readFileSync(parte), inicio, tamanho);
        rmSync(parte);
        if (nomes) return nomes;
    }
    return parar('não foi possível ler o índice do pacote no ar');
}

function listar(raiz, pasta = raiz) {
    return readdirSync(pasta, { withFileTypes: true }).flatMap((e) => {
        const caminho = join(pasta, e.name);
        return e.isDirectory() ? listar(raiz, caminho) : [relative(raiz, caminho).replaceAll('\\', '/')];
    });
}

function compactar(raiz, nomes, destino) {
    const partes = [];
    const indice = [];
    let posicao = 0;
    for (const nome of nomes) {
        const dados = readFileSync(join(raiz, nome));
        const comprimido = deflateRawSync(dados);
        const n = Buffer.from(nome, 'utf8');
        const comum = Buffer.alloc(26);
        comum.writeUInt16LE(20, 0);
        comum.writeUInt16LE(0x800, 2);
        comum.writeUInt16LE(8, 4);
        comum.writeUInt16LE(0x5c21, 8);
        comum.writeUInt32LE(crc32(dados), 10);
        comum.writeUInt32LE(comprimido.length, 14);
        comum.writeUInt32LE(dados.length, 18);
        comum.writeUInt16LE(n.length, 22);
        const local = Buffer.concat([Buffer.from([0x50, 0x4b, 3, 4]), comum, n]);
        const final = Buffer.alloc(14);
        final.writeUInt32LE(posicao, 10);
        indice.push(Buffer.concat([Buffer.from([0x50, 0x4b, 1, 2, 20, 0]), comum, final, n]));
        partes.push(local, comprimido);
        posicao += local.length + comprimido.length;
    }
    const central = Buffer.concat(indice);
    const fim = Buffer.alloc(22);
    fim.writeUInt32LE(0x06054b50, 0);
    fim.writeUInt16LE(nomes.length, 8);
    fim.writeUInt16LE(nomes.length, 10);
    fim.writeUInt32LE(central.length, 12);
    fim.writeUInt32LE(posicao, 16);
    writeFileSync(destino, Buffer.concat([...partes, central, fim]));
}

const MANIFESTO = {
    manifestVersion: 1,
    deployments: { aspNetCoreWeb: [{ name: 'app', parameters: { appBundle: '.', iisPath: '/', iisWebSite: 'Default Web Site' } }] },
};

async function testarSubida(pasta) {
    const exe = readdirSync(pasta).find((nome) => nome === `${basename(op.projeto, '.csproj')}.exe`);
    if (!exe) return parar('executável da aplicação não encontrado no pacote');
    const porta = 5900 + (process.pid % 90);
    const env = { ...process.env, AWS_PROFILE: 'nenhum', AWS_EC2_METADATA_DISABLED: 'true', ASPNETCORE_URLS: `http://127.0.0.1:${porta}` };
    delete env.AWS_ACCESS_KEY_ID;
    delete env.AWS_SECRET_ACCESS_KEY;
    delete env.AWS_SESSION_TOKEN;
    for (const par of op.env) env[par.slice(0, par.indexOf('='))] = par.slice(par.indexOf('=') + 1);
    const processo = spawn(join(pasta, exe), { cwd: pasta, env, stdio: 'ignore' });
    let status = 0;
    for (let i = 0; i < 30 && !status && processo.exitCode === null; i++) {
        await esperar(1000);
        status = await fetch(`http://127.0.0.1:${porta}/`, { redirect: 'manual', signal: AbortSignal.timeout(3000) }).then((r) => r.status, () => 0);
    }
    processo.kill();
    await new Promise((ok) => (processo.exitCode === null && processo.signalCode === null ? processo.once('exit', ok) : ok()));
    if (!status || status >= 500) parar(`a aplicação não subiu nesta máquina (resposta ${status || 'nenhuma'})`);
    console.log(`subida local: ok (HTTP ${status} em /)`);
}

async function pacote() {
    exigir('app', 'ambiente', 'ref', 'projeto', 'versao', 'saida');
    const atual = estado();
    const origem = pacoteDaVersao(atual.VersionLabel);
    if (pacoteDaVersao(op.versao)) parar(`a versão ${op.versao} já existe`);
    console.log(`no ar: ${atual.VersionLabel} (${atual.Status}, ${atual.Health})`);
    const raiz = rodar('git', ['rev-parse', '--show-toplevel']);
    const commit = rodar('git', ['rev-parse', '--short', `${op.ref}^{commit}`]);
    const temporaria = mkdtempSync(join(tmpdir(), 'pb-'));
    const fonte = join(temporaria, 'f');
    const publicada = join(temporaria, 'p');
    process.on('exit', () => {
        spawnSync('git', ['-C', raiz, 'worktree', 'remove', '--force', fonte]);
        rmSync(temporaria, { recursive: true, force: true, maxRetries: 5 });
    });
    rodar('git', ['-C', raiz, 'worktree', 'add', '--detach', fonte, commit]);
    rodar('dotnet', ['publish', join(fonte, op.projeto), '-c', 'Release', '-r', 'win-x64', '--self-contained', 'true', '-o', publicada]);
    writeFileSync(join(publicada, 'aws-windows-deployment-manifest.json'), JSON.stringify(MANIFESTO, null, 2));

    for (const regra of op.exige) {
        const arquivo = regra.slice(0, regra.indexOf('='));
        const texto = regra.slice(regra.indexOf('=') + 1);
        if (!existsSync(join(publicada, arquivo)) || !readFileSync(join(publicada, arquivo), 'utf8').includes(texto)) parar(`${arquivo} não contém ${texto}: configuração de outro ambiente?`);
    }
    if (op.exige.length) console.log('configuração do ambiente: ok');

    const novos = listar(publicada);
    const antigos = arquivosNoAr(origem, temporaria);
    const faltam = antigos.filter((nome) => !novos.includes(nome));
    const aMais = novos.filter((nome) => !antigos.includes(nome));
    console.log(`arquivos: ${antigos.length} no ar, ${novos.length} no pacote`);
    if (faltam.length) console.log(`  faltam ${faltam.length}: ${faltam.slice(0, 20).join(', ')}`);
    if (aMais.length) console.log(`  a mais ${aMais.length}: ${aMais.slice(0, 20).join(', ')}`);
    const esperadas = op.esperadas ? new RegExp(op.esperadas) : null;
    const semExplicacao = [...faltam, ...aMais].filter((nome) => !esperadas?.test(nome));
    if (semExplicacao.length) parar(`${semExplicacao.length} diferenças sem explicação; confira o uso no código e repita com --esperadas "<regex>"`);

    const zip = join(op.saida, `${op.versao}.zip`);
    compactar(publicada, novos, zip);
    const conteudo = readFileSync(zip);
    if (arquivosDoZip(conteudo, 0).length !== novos.length) parar('o zip não tem todos os arquivos');
    rodar('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference='Stop'; Add-Type -A System.IO.Compression.FileSystem; $z=[IO.Compression.ZipFile]::OpenRead('${zip.replaceAll("'", "''")}'); $b=New-Object byte[] 1048576; foreach($e in $z.Entries){$s=$e.Open(); $t=0; while(($n=$s.Read($b,0,$b.Length)) -gt 0){$t+=$n}; $s.Dispose(); if($t -ne $e.Length){throw $e.FullName}}; $z.Dispose()`]);
    await testarSubida(publicada);
    writeFileSync(join(op.saida, `${op.versao}.json`), JSON.stringify({ app: op.app, ambiente: op.ambiente, versao: op.versao, commit, ref: op.ref, anterior: atual.VersionLabel, arquivos: novos.length, bytes: statSync(zip).size, bucket: origem.S3Bucket }, null, 2));
    console.log(`PRONTO: ${zip} (${(conteudo.length / 1048576).toFixed(0)} MB, ${novos.length} arquivos, commit ${commit})`);
}

async function publicar() {
    exigir('app', 'ambiente', 'versao', 'saida', 'confirmo');
    if (op.confirmo !== op.ambiente) parar('--confirmo precisa repetir o nome do ambiente autorizado pelo usuário');
    const dados = JSON.parse(readFileSync(join(op.saida, `${op.versao}.json`), 'utf8'));
    if (dados.ambiente !== op.ambiente || dados.app !== op.app) parar(`o pacote foi montado para ${dados.app}/${dados.ambiente}`);
    const zip = join(op.saida, `${op.versao}.zip`);
    if (statSync(zip).size !== dados.bytes || arquivosDoZip(readFileSync(zip), 0).length !== dados.arquivos) parar('o pacote mudou depois de conferido');
    const antes = estado();
    if (antes.Status !== 'Ready' || antes.Health !== 'Green') parar(`ambiente ${antes.Status}/${antes.Health}; só publica com Ready/Green`);
    if (antes.VersionLabel !== dados.anterior) parar(`a versão no ar mudou para ${antes.VersionLabel}; monte o pacote de novo`);

    if (op.url) {
        const status = await consultar(op.url);
        if (status !== 200) parar(`${op.url} responde ${status || 'nada'} antes da troca; use o endereço de saúde que responde 200`);
    }

    const chave = `${op.app}/${op.versao}.zip`;
    aws('s3', 'cp', zip, `s3://${dados.bucket}/${chave}`, '--only-show-errors');
    aws('elasticbeanstalk', 'create-application-version', '--application-name', op.app, '--version-label', op.versao, '--description', op.descricao ?? `${dados.ref} ${dados.commit}`, '--source-bundle', `S3Bucket=${dados.bucket},S3Key=${chave}`);
    const inicio = new Date();
    aws('elasticbeanstalk', 'update-environment', '--environment-name', op.ambiente, '--version-label', op.versao);
    console.log(`${inicio.toLocaleTimeString('pt-BR')} troca iniciada`);
    let falhas = 0;
    let consultas = 0;
    let agora = antes;
    for (let i = 1; Date.now() - inicio < 30 * 60000; i++) {
        await esperar(4000);
        if (op.url) {
            const status = await consultar(op.url);
            consultas++;
            if (status !== 200) {
                falhas++;
                console.log(`${new Date().toLocaleTimeString('pt-BR')} resposta ${status || 'nenhuma'}`);
            }
        }
        if (i % 4 === 0) {
            agora = estado();
            if (agora.Status === 'Ready') break;
        }
    }
    console.log(`${new Date().toLocaleTimeString('pt-BR')} ${agora.Status}/${agora.Health} versão ${agora.VersionLabel}${op.url ? `; ${falhas} falhas em ${consultas} consultas` : ''}`);
    const eventos = awsJson('elasticbeanstalk', 'describe-events', '--environment-name', op.ambiente, '--start-time', inicio.toISOString(), '--max-items', '15').Events;
    for (const e of eventos.reverse()) console.log(`  ${e.Severity} ${e.Message.slice(0, 160)}`);
    console.log(`Para voltar: aws elasticbeanstalk update-environment --environment-name ${op.ambiente} --version-label ${dados.anterior}`);
    if (agora.VersionLabel !== op.versao || agora.Status !== 'Ready' || agora.Health !== 'Green') parar('a troca não terminou saudável');
    console.log('PUBLICADO');
}

if (comando === 'pacote') await pacote();
else if (comando === 'publicar') await publicar();
else console.log(AJUDA);
