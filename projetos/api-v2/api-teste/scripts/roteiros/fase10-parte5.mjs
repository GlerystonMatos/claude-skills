import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-qAt'],
    { input: c, env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();
let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };
const texto = (r) => typeof r.corpo === 'string' ? r.corpo : JSON.stringify(r.corpo);
async function chamar(metodo, caminho, { token, corpo } = {}) {
    const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, corpo: tipo.includes('json') ? await r.json().catch(() => null) : await r.text() };
}
async function entrar(identidade, senha) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${identidade}:${senha}`, 'utf8').toString('base64') } });
    const corpo = await r.json().catch(() => null);
    return corpo?.usuario?.auth_token ? 'Token ' + corpo.usuario.auth_token : null;
}

const empresaId = sql(`select id from empresas where login='testedocs'`);
const admin = await entrar('testedocs@testedocs', 'testedocs@123');
confere('login do administrador', !!admin);
const execucao = Date.now().toString(36).toUpperCase();

console.log('Tipos de romaneio');
const criarTipo = async (descricao) => {
    await chamar('POST', '/tipos_romaneios', { token: admin, corpo: { tipos_romaneio: { descricao } } });
    return sql(`select id from tipos_romaneios where empresa_id=${empresaId} and descricao=upper('${descricao}')`);
};
const tipoA = await criarTipo(`Tipo P5 A ${execucao}`);
const tipoB = await criarTipo(`Tipo P5 B ${execucao}`);
confere('cria dois tipos para o teste', !!tipoA && !!tipoB);
let r = await chamar('PUT', `/tipos_romaneios/${tipoA}`, { token: admin, corpo: { tipos_romaneio: { descricao: `Tipo P5 C ${execucao}` } } });
confere('renomeia o tipo', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('nova descrição gravada em maiúsculas', sql(`select descricao from tipos_romaneios where id=${tipoA}`) === `TIPO P5 C ${execucao}`);
r = await chamar('PUT', `/tipos_romaneios/${tipoA}`, { token: admin, corpo: { tipos_romaneio: { descricao: `tipo p5 b ${execucao}` } } });
confere('recusa descrição repetida com 422', r.status === 422, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('PUT', `/tipos_romaneios/${tipoA}`, { token: admin, corpo: { tipos_romaneio: { descricao: '  ' } } });
confere('recusa descrição vazia com 422', r.status === 422, `${r.status} ${texto(r)?.slice(0, 200)}`);

const tipoEmUso = sql(`select r.tipos_romaneio_id from romaneios r join tipos_romaneios t on t.id = r.tipos_romaneio_id
    where t.empresa_id=${empresaId} order by r.id limit 1`);
confere('existe tipo em uso por romaneio', !!tipoEmUso);
if (tipoEmUso) {
    r = await chamar('DELETE', `/tipos_romaneios/${tipoEmUso}`, { token: admin });
    confere('exclusão de tipo em uso devolve 409', r.status === 409, `${r.status} ${texto(r)?.slice(0, 200)}`);
    confere('erro com código EM_USO', r.corpo?.codigo === 'EM_USO', texto(r)?.slice(0, 200));
    confere('mensagem clara para o usuário', /já está em uso/.test(r.corpo?.mensagem || ''), texto(r)?.slice(0, 200));
    confere('tipo em uso continua cadastrado', sql(`select count(*) from tipos_romaneios where id=${tipoEmUso}`) === '1');
}
r = await chamar('DELETE', `/tipos_romaneios/${tipoB}`, { token: admin });
confere('exclui tipo sem uso', r.status === 204, `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log('Grupos de usuários');
const criarGrupo = async (descricao) => {
    const resposta = await chamar('POST', '/grupos', { token: admin, corpo: { descricao } });
    return resposta.corpo?.id ?? sql(`select id from grupos where empresa_id=${empresaId} and descricao='${descricao}'`);
};
const grupoA = await criarGrupo(`Grupo P5 A ${execucao}`);
const grupoB = await criarGrupo(`Grupo P5 B ${execucao}`);
confere('cria dois grupos para o teste', !!grupoA && !!grupoB);
r = await chamar('PUT', `/grupos/${grupoA}`, { token: admin, corpo: { descricao: `Grupo P5 C ${execucao}` } });
confere('renomeia o grupo', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('nova descrição do grupo gravada', sql(`select descricao from grupos where id=${grupoA}`) === `Grupo P5 C ${execucao}`);
r = await chamar('PUT', `/grupos/${grupoA}`, { token: admin, corpo: { descricao: `Grupo P5 B ${execucao}` } });
confere('recusa grupo com descrição repetida com 422', r.status === 422, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('PUT', `/grupos/${grupoA}`, { token: admin, corpo: { descricao: '' } });
confere('recusa grupo sem descrição com 422', r.status === 422, `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log('Perfis');
const perfil = sql(`insert into perfils (descricao, empresa_id, created_at, updated_at, role_base)
    values ('Perfil P5 ${execucao}', ${empresaId}, now(), now(), 'ADMIN_USER') returning id`);
r = await chamar('PUT', `/perfis/${perfil}`, { token: admin, corpo: { perfil: { descricao: `Perfil P5 renomeado ${execucao}` } } });
confere('edita o perfil', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('edição sem role_base mantém o tipo de acesso', sql(`select role_base from perfils where id=${perfil}`) === 'ADMIN_USER',
    sql(`select coalesce(role_base, 'nulo') from perfils where id=${perfil}`));
confere('perfis anteriores receberam VISUALIZAR_DASHBOARD', sql(`select count(*) from perfils p where p.created_at < (select installed_on from flyway_schema_history where script like '%0080%')
    and not exists (select 1 from perfil_permissoes pp join permissoes pe on pe.id = pp.permissao_id
                    where pp.perfil_id = p.id and pe.nome = 'VISUALIZAR_DASHBOARD')`) === '0');

console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
