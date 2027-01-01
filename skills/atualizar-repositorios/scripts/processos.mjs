import { spawnSync } from 'node:child_process';
import { existsSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { basename, join, resolve, sep } from 'node:path';
import {
    alteracoesSemCommit, caminhoRelativo, CENTRAL, criarGit, curto, emAndamento, escolherRepositorios, lerConfiguracao, nomeDoRepositorio, opcao,
    pastaDosProjetos, primeiraLinha,
} from './comum.mjs';

const USO = `Uso: node processos.mjs ver [--so <pasta,pasta>]
     node processos.mjs decidir <pasta> <sim|não>
     node processos.mjs executar <pasta>
Opções: [--pasta <projetos>] [--config <pasta de configurações>] [--estado <arquivo>]`;
// Fica fora do git: as decisões são desta máquina.
const ARQUIVO_ESTADO = resolve(opcao('estado') ?? join(CENTRAL, '.processos-maquina.json'));
const PREFIXO_SKILL = 'skill ';

function sair(mensagem, codigo = 1) {
    console.log(mensagem);
    process.exit(codigo);
}

const lerEstado = () => (existsSync(ARQUIVO_ESTADO) ? JSON.parse(readFileSync(ARQUIVO_ESTADO, 'utf8')) : {});

function gravarEstado(nome, dados) {
    const estado = { ...lerEstado(), [nome]: dados };
    writeFileSync(`${ARQUIVO_ESTADO}.novo`, `${JSON.stringify(estado, null, 2)}\n`);
    renameSync(`${ARQUIVO_ESTADO}.novo`, ARQUIVO_ESTADO);
}

async function bloqueio(git) {
    if (await emAndamento(git)) return 'há rebase, merge ou cherry-pick em andamento';
    const sujo = await alteracoesSemCommit(git);
    if (sujo) return `${sujo} alteração(ões) sem commit`;
    const branch = (await git.rodar('branch', '--show-current')).saida;
    if (!branch) return 'HEAD solto';
    const origem = (await git.rodar('rev-parse', '--verify', '--quiet', `refs/remotes/origin/${branch}`)).saida;
    const atual = (await git.rodar('rev-parse', 'HEAD')).saida;
    return origem === atual ? null : `${branch} não está igual à origem`;
}

async function carregar(raiz, pasta) {
    const git = criarGit(pasta);
    const { repo } = await nomeDoRepositorio(git, pasta);
    const config = lerConfiguracao(join(resolve(opcao('config') ?? join(CENTRAL, 'projetos')), repo, 'atualizar-repositorios.md'), basename(pasta));
    if (!config?.processo || config.ignorar) return null;
    const nome = caminhoRelativo(raiz, pasta);
    const salvo = lerEstado()[nome];
    return {
        nome, pasta, git,
        processo: config.processo,
        skill: config.processo.startsWith(PREFIXO_SKILL) ? config.processo.slice(PREFIXO_SKILL.length).trim() : null,
        // Processo trocado na configuração pede uma decisão nova.
        salvo: salvo?.processo === config.processo ? salvo : undefined,
        commit: (await git.rodar('rev-parse', 'HEAD')).saida,
    };
}

async function situacao(projeto) {
    const { salvo, skill, processo, commit, git } = projeto;
    if (salvo?.decisao === 'não') return 'NAO nesta máquina';
    const motivo = await bloqueio(git);
    if (motivo) return `PULADO: ${motivo}`;
    if (!salvo) return `PERGUNTAR: ${processo}`;
    if (skill) return `USAR A SKILL ${skill}`;
    if (salvo.commit === commit) return `EM DIA (${curto(commit)})`;
    return `EXECUTAR: ${processo} (${salvo.commit ? `${curto(salvo.commit)} -> ` : 'primeira vez, '}${curto(commit)})`;
}

const [comando, alvo, resposta] = process.argv.slice(2);
if (!['ver', 'decidir', 'executar'].includes(comando)) sair(USO, 2);
const raiz = resolve(opcao('pasta') ?? pastaDosProjetos());
if (!existsSync(raiz)) sair(`ERRO: a pasta ${raiz} não existe.`, 2);

if (comando === 'ver') {
    const projetos = await Promise.all(escolherRepositorios(raiz, opcao('so')).map((pasta) => carregar(raiz, pasta)));
    for (const projeto of projetos.filter(Boolean)) console.log(`${projeto.nome}: ${await situacao(projeto)}`);
    process.exit(0);
}

if (!alvo || alvo.startsWith('--')) sair(USO, 2);
const encontrados = escolherRepositorios(raiz, alvo);
if (encontrados.length !== 1) sair(`ERRO: "${alvo}" corresponde a ${encontrados.length} repositórios; use o caminho a partir de ${raiz}.`, 2);
const projeto = await carregar(raiz, encontrados[0]);
if (!projeto) sair(`ERRO: ${alvo} não tem "Processo" na configuração.`, 2);

if (comando === 'decidir') {
    const decisao = { sim: 'sim', não: 'não', nao: 'não' }[resposta?.toLowerCase()];
    if (!decisao) sair(USO, 2);
    gravarEstado(projeto.nome, { ...projeto.salvo, decisao, processo: projeto.processo });
    sair(`${projeto.nome}: ${decisao} nesta máquina (${projeto.processo})`, 0);
}

if (projeto.salvo?.decisao !== 'sim') sair(`${projeto.nome}: não autorizado nesta máquina; nada executado.`);
if (projeto.skill) sair(`${projeto.nome}: o processo é a skill ${projeto.skill}; nada executado.`);
const busca = await projeto.git.buscar();
if (!busca.ok) sair(`${projeto.nome}: PULADO, fetch falhou: ${primeiraLinha(busca.erro)}`);
const motivo = await bloqueio(projeto.git);
if (motivo) sair(`${projeto.nome}: PULADO, ${motivo}; nada executado.`);
if (projeto.salvo.commit === projeto.commit) sair(`${projeto.nome}: já em dia (${curto(projeto.commit)}).`, 0);
const script = resolve(projeto.pasta, projeto.processo);
if (!script.startsWith(projeto.pasta + sep) || !script.endsWith('.ps1') || !existsSync(script)) {
    sair(`${projeto.nome}: "${projeto.processo}" não é um script .ps1 do repositório.`);
}
const { status } = spawnSync('powershell', ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script], { cwd: projeto.pasta, stdio: ['ignore', 'inherit', 'inherit'] });
if (status !== 0) sair(`${projeto.nome}: FALHOU (código ${status}); será tentado de novo na próxima vez.`);
gravarEstado(projeto.nome, { ...projeto.salvo, commit: projeto.commit, em: new Date().toISOString() });
console.log(`${projeto.nome}: feito (${curto(projeto.commit)})`);
