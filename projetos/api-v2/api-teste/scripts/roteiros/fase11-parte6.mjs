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

console.log('Erros de negócio do emissor');
let r = await chamar('POST', '/emissor/mdfe/999999/encerrar', { token: admin, corpo: {} });
confere('regra de negócio continua 400', r.status === 400, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('corpo continua sendo a mensagem em texto', r.corpo === 'O código do município de encerramento é obrigatório.', texto(r)?.slice(0, 200));
r = await chamar('GET', '/emissor/cte/999999/consultar', { token: admin });
confere('documento de outra empresa ou inexistente devolve 400 com mensagem', r.status === 400 && r.corpo === 'Documento não encontrado.',
    `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('POST', '/emissor/cte/999999/cancelar', { token: admin, corpo: { justificativa: 'curta' } });
confere('cancelamento inválido continua 400', r.status === 400, `${r.status} ${texto(r)?.slice(0, 200)}`);

console.log('Endpoints que não existiam de fato');
for (const caminho of ['/auditorias', '/clientes', '/perfil_modulos']) {
    r = await chamar('GET', caminho, { token: admin });
    confere(`${caminho} devolve 404 em vez de 500`, r.status === 404, `${r.status} ${texto(r)?.slice(0, 120)}`);
}
r = await chamar('POST', '/romaneios', { token: admin, corpo: {} });
confere('POST /romaneios devolve 405 em vez de 500', r.status === 405, `${r.status} ${texto(r)?.slice(0, 120)}`);

console.log('Campos que o corpo não pode mais alterar');
const grupoExistente = sql(`insert into grupos (id, empresa_id, descricao, created_at, updated_at)
    values (nextval('grupos_id_seq'), ${empresaId}, 'Grupo P6 base ${execucao}', now(), now()) returning id`);
r = await chamar('POST', '/grupos', { token: admin, corpo: { id: Number(grupoExistente), empresaId: 999999, descricao: `Grupo P6 novo ${execucao}` } });
confere('cria grupo', r.status === 201, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('id enviado no corpo é ignorado', r.corpo?.id && String(r.corpo.id) !== grupoExistente, texto(r)?.slice(0, 200));
confere('grupo existente não foi sobrescrito', sql(`select descricao from grupos where id=${grupoExistente}`) === `Grupo P6 base ${execucao}`);
confere('grupo novo fica na empresa logada', sql(`select empresa_id from grupos where descricao='Grupo P6 novo ${execucao}'`) === empresaId);
const usuario = sql(`select id from usuarios where empresa_id=${empresaId} order by id limit 1`);
r = await chamar('PUT', `/grupos/${grupoExistente}/usuarios`, { token: admin, corpo: [{ id: Number(usuario), login: 'ignorado' }] });
confere('adiciona usuário ao grupo pela lista de ids', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('vínculo gravado', sql(`select count(*) from grupos_usuarios where grupo_id=${grupoExistente} and usuario_id=${usuario}`) === '1');

const perfilExistente = sql(`select id from perfils where empresa_id=${empresaId} order by id limit 1`);
const descricaoPerfilExistente = sql(`select descricao from perfils where id=${perfilExistente}`);
r = await chamar('POST', '/perfis', { token: admin, corpo: { perfil: { id: Number(perfilExistente), descricao: `Perfil P6 ${execucao}`, role_base: 'APP_USER' } } });
confere('cria perfil', r.status === 201, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('perfil existente não foi sobrescrito', sql(`select descricao from perfils where id=${perfilExistente}`) === descricaoPerfilExistente);
confere('role_base do corpo é gravado', sql(`select role_base from perfils where descricao='Perfil P6 ${execucao}'`) === 'APP_USER');

console.log('Situação da ocorrência pelo painel');
r = await chamar('POST', '/ocorrencias', { token: admin, corpo: { ocorrencia: { codigo: `P6${execucao}`.slice(0, 10), descricao: `Ocorrência P6 ${execucao}` } } });
const ocorrencia = r.corpo?.ocorrencia?.id;
confere('cria ocorrência', r.status === 201 && !!ocorrencia, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('PUT', `/ocorrencias/${ocorrencia}`, { token: admin,
    corpo: { ocorrencia: { codigo: 'outro', descricao: `Ocorrência P6 ${execucao}`, situacao_registro: 'BLOQUEADO' } } });
confere('edita ocorrência', r.status === 200, `${r.status} ${texto(r)?.slice(0, 200)}`);
confere('situacao_registro enviado pelo painel é gravado', sql(`select situacao_registro from ocorrencias where id=${ocorrencia}`) === 'BLOQUEADO');
confere('código continua o original', sql(`select codigo from ocorrencias where id=${ocorrencia}`) === `P6${execucao}`.slice(0, 10));
r = await chamar('PUT', `/ocorrencias/${ocorrencia}`, { token: admin,
    corpo: { ocorrencia: { descricao: `Ocorrência P6 ${execucao}`, situacao_registro: 'ATIVO' } } });
confere('reativa ocorrência pela edição', r.status === 200 && sql(`select situacao_registro from ocorrencias where id=${ocorrencia}`) === 'ATIVO');

console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
