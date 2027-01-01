import { existsSync, readFileSync } from 'node:fs';
import { basename, join, resolve } from 'node:path';
import {
    alteracoesSemCommit, caminhoRelativo, CENTRAL, criarGit, curto, emAndamento, escolherRepositorios, lerConfiguracao, nomeDoRepositorio, opcao,
    pastaDosProjetos, primeiraLinha,
} from './comum.mjs';

const BRANCH_DE_TRABALHO = 'gm/projeto';
const SIMULTANEOS = 8;
const USO = 'Uso: node atualizar.mjs <ver|atualizar> [--pasta <projetos>] [--so <pasta,pasta>] [--config <pasta de configurações>]';

async function situacao({ rodar, existe }, branch) {
    const remoto = `refs/remotes/origin/${branch}`;
    const local = `refs/heads/${branch}`;
    const [temLocal, temRemoto] = [await existe(local), await existe(remoto)];
    if (!temRemoto) return { tipo: temLocal ? 'so-local' : 'nao-existe' };
    if (!temLocal) return { tipo: 'criar' };
    const [frente, atras] = (await rodar('rev-list', '--left-right', '--count', `${local}...${remoto}`)).saida.split(/\s+/).map(Number);
    const hash = (await rodar('rev-parse', local)).saida;
    if (!frente) return { tipo: atras ? 'avancar' : 'igual', atras, hash };
    if (!atras) return { tipo: 'a-enviar', frente, hash };
    // Origem reescrita: tudo o que há aqui já esteve publicado, então não há trabalho local a perder.
    // Lê o arquivo porque o "git reflog" não mostra o hash anterior ao primeiro registro.
    const registro = (await rodar('rev-parse', '--path-format=absolute', '--git-path', `logs/${remoto}`)).saida;
    const antigos = existsSync(registro) ? readFileSync(registro, 'utf8').split('\n').flatMap((linha) => linha.split(' ', 2)) : [];
    for (const antigo of new Set(antigos.filter((valor) => /^[0-9a-f]{40,64}$/.test(valor) && !/^0+$/.test(valor)))) {
        if ((await rodar('merge-base', '--is-ancestor', hash, antigo)).ok) return { tipo: 'reescrito', frente, atras, hash };
    }
    return { tipo: 'divergente', frente, atras, hash };
}

async function aplicar(git, branch, estado, atual) {
    const remoto = `refs/remotes/origin/${branch}`;
    if (estado.tipo === 'criar') return git.rodar('branch', '--track', branch, `origin/${branch}`);
    if (estado.tipo === 'avancar') {
        return branch === atual ? git.rodar('merge', '--ff-only', '--quiet', remoto) : git.rodar('fetch', '--quiet', '.', `${remoto}:refs/heads/${branch}`);
    }
    return branch === atual ? git.rodar('reset', '--keep', remoto) : git.rodar('branch', '--force', branch, `origin/${branch}`);
}

const DESCRICAO = {
    criar: () => 'só na origem: criar na máquina',
    avancar: (e) => `avançar ${e.atras} commit(s)`,
    reescrito: (e) => `origem reescrita: alinhar (estava em ${curto(e.hash)})`,
};

async function processar(pasta, raiz, pastaConfig, alterar) {
    const nome = caminhoRelativo(raiz, pasta);
    const linhas = [];
    const avisos = [];
    const fim = () => ({ nome, linhas, avisos });
    const git = criarGit(pasta);
    const { origem, repo } = await nomeDoRepositorio(git, pasta);
    const config = lerConfiguracao(join(pastaConfig, repo, 'atualizar-repositorios.md'), basename(pasta));
    if (config?.ignorar) {
        linhas.push('fora da rotina pela configuração');
        return fim();
    }
    if (!origem) {
        avisos.push('sem origin');
        return fim();
    }
    const busca = await git.buscar();
    if (!busca.ok) {
        avisos.push(`fetch falhou, nada alterado: ${primeiraLinha(busca.erro)}`);
        return fim();
    }
    if (await emAndamento(git)) {
        avisos.push('há rebase, merge ou cherry-pick em andamento: nada alterado');
        return fim();
    }

    const refs = (await git.rodar('for-each-ref', '--format=%(refname:short)|%(upstream:short)|%(upstream:track)', 'refs/heads')).saida;
    const locais = refs.split(/\r?\n/).filter(Boolean).map((linha) => linha.split('|'));
    const temTrabalho = (await git.existe(`refs/heads/${BRANCH_DE_TRABALHO}`)) || (await git.existe(`refs/remotes/origin/${BRANCH_DE_TRABALHO}`));

    if (!config) {
        avisos.push(`SEM CONFIGURACAO (projetos/${repo}/atualizar-repositorios.md): nada alterado; na máquina: ${locais.map(([b]) => b).join(', ')}`);
        const remotos = (await git.rodar('for-each-ref', '--format=%(refname:lstrip=3)', 'refs/remotes/origin')).saida.split(/\r?\n/);
        linhas.push(`na origem: ${remotos.filter((b) => b && b !== 'HEAD').join(', ')}`);
        return fim();
    }

    const branches = [...new Set([...config.branches, ...(temTrabalho ? [BRANCH_DE_TRABALHO] : [])])];
    const destino = temTrabalho ? BRANCH_DE_TRABALHO : config.checkout;
    const atual = async () => (await git.rodar('branch', '--show-current')).saida;
    const sujo = await alteracoesSemCommit(git);
    if (sujo) {
        avisos.push(`PULADO: ${sujo} alteração(ões) sem commit; nada alterado`);
        return fim();
    }
    const retidos = [];
    for (const branch of branches) {
        const { tipo, frente, atras } = await situacao(git, branch);
        if (tipo === 'a-enviar') retidos.push(`${branch}: ${frente} commit(s) só na máquina, a enviar`);
        if (tipo === 'divergente') retidos.push(`${branch}: DIVERGENTE, ${frente} só na máquina e ${atras} só na origem`);
    }
    if (retidos.length) {
        avisos.push(...retidos, 'PULADO: há commit não enviado; nada alterado');
        return fim();
    }

    if (config.aliases.length) {
        for (const alias of config.aliases) {
            if (!(await git.rodar('config', '--get', `alias.${alias}`)).ok) {
                avisos.push(`alias ${alias} não existe nesta máquina: atualização feita sem ele`);
                continue;
            }
            linhas.push(`${alterar ? 'rodou' : 'rodaria'} git ${alias}`);
            if (!alterar) continue;
            const resultado = await git.rodar(alias);
            if (!resultado.ok) {
                avisos.push(`git ${alias} falhou, parei aqui: ${primeiraLinha(resultado.erro)}`);
                return fim();
            }
        }
    }

    for (const branch of branches) {
        const estado = await situacao(git, branch);
        if (estado.tipo === 'igual') linhas.push(`${branch}: igual à origem (${curto(estado.hash)})`);
        else if (estado.tipo === 'a-enviar') avisos.push(`${branch}: ${estado.frente} commit(s) só na máquina, a enviar`);
        else if (estado.tipo === 'divergente') avisos.push(`${branch}: DIVERGENTE, ${estado.frente} só na máquina e ${estado.atras} só na origem; não alterado`);
        else if (estado.tipo === 'so-local') {
            if (!locais.some(([local, , rastreio]) => local === branch && rastreio === '[gone]')) avisos.push(`${branch}: configurado, mas não existe na origem; não alterado`);
        } else if (estado.tipo === 'nao-existe') linhas.push(`${branch}: não existe na máquina nem na origem`);
        else {
            const descricao = DESCRICAO[estado.tipo](estado);
            if (!alterar) {
                linhas.push(`${branch}: ${descricao}`);
                continue;
            }
            const resultado = await aplicar(git, branch, estado, await atual());
            const confere = (await situacao(git, branch)).tipo === 'igual';
            if (resultado.ok && confere) linhas.push(`${branch}: ${descricao} - feito`);
            else avisos.push(`${branch}: não consegui ${descricao}: ${primeiraLinha(resultado.erro)}`);
        }
    }

    for (const [branch, upstream, estado] of locais) {
        if (estado === '[gone]') {
            const exclusivos = (await git.rodar('rev-list', '--count', `refs/heads/${branch}`, '--not', '--remotes=origin')).saida;
            avisos.push(`${branch}: ORFAO, apagado na origem; ${exclusivos} commit(s) só na máquina`);
        } else if (!branches.includes(branch)) {
            if (upstream) avisos.push(`${branch}: FORA DA CONFIGURACAO; não atualizado`);
            else linhas.push(`${branch}: só na máquina, sem origem; mantido`);
        }
    }

    const agora = await atual();
    if (destino && agora !== destino) {
        if (!alterar) linhas.push(`checkout: ${agora} -> ${destino}`);
        else if (await alteracoesSemCommit(git)) avisos.push(`checkout mantido em ${agora || 'HEAD solto'} por causa das alterações sem commit (seria ${destino})`);
        else {
            const troca = await git.rodar('checkout', '--quiet', destino, '--');
            if (!troca.ok) avisos.push(`checkout em ${destino} falhou: ${primeiraLinha(troca.erro)}`);
        }
    }
    linhas.push(`branch atual: ${await atual()}`);
    return fim();
}

const comando = process.argv[2];
if (!['ver', 'atualizar'].includes(comando)) {
    console.log(USO);
    process.exit(2);
}
const raiz = resolve(opcao('pasta') ?? pastaDosProjetos());
if (!existsSync(raiz)) {
    console.log(`ERRO: a pasta ${raiz} não existe.`);
    process.exit(2);
}
const repositorios = escolherRepositorios(raiz, opcao('so'));
if (!repositorios.length) {
    console.log('ERRO: nenhum repositório encontrado.');
    process.exit(2);
}

const resultados = [];
const fila = repositorios.map((pasta, indice) => ({ pasta, indice }));
await Promise.all(Array.from({ length: SIMULTANEOS }, async () => {
    for (let item = fila.shift(); item; item = fila.shift()) {
        resultados[item.indice] = await processar(item.pasta, raiz, resolve(opcao('config') ?? join(CENTRAL, 'projetos')), comando === 'atualizar');
    }
}));

for (const { nome, linhas, avisos } of resultados) {
    console.log(`\n## ${nome}`);
    for (const linha of linhas) console.log(`  ${linha}`);
    for (const aviso of avisos) console.log(`  AVISO ${aviso}`);
}
const comAviso = resultados.filter((r) => r.avisos.length).length;
console.log(`\n${resultados.length} repositórios, ${comAviso} com aviso${comando === 'ver' ? ' (só consulta: nenhum branch alterado)' : ''}`);
process.exitCode = comAviso ? 1 : 0;
