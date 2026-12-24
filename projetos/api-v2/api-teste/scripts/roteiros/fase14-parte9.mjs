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
const outraEmpresaId = sql(`select id from empresas where login='outraemp'`);
const admin = await entrar('testedocs@testedocs', 'testedocs@123');
const outra = await entrar('outraemp@outraemp', 'outraemp@123');
confere('login das duas empresas', !!admin && !!outra);
const outroEmitenteId = sql(`select id from empresas_emitentes where empresa_id=${outraEmpresaId} order by id limit 1`);
const execucao = Date.now() % 100000;
for (const [tabela, sequencia] of [['documentos', 'documentos_id_seq'], ['ctes', 'ctes_id_seq']])
    sql(`select setval('${sequencia}', greatest((select coalesce(max(id), 1) from ${tabela}), (select last_value from ${sequencia})))`);
const cteBase = sql(`select d.id from documentos d join ctes c on c.documento_id=d.id where d.empresa_id=${empresaId} and d.tipo='CTE' order by d.id limit 1`);

function cte(ordem, status, { tipo = 0, complementa, substitui, empresa = empresaId, emitente } = {}) {
    const numero = ordem * 100000 + execucao;
    const chave = `2326121122233300018157001${String(numero).padStart(9, '0')}1${String(numero).padStart(8, '0')}0`;
    const id = Number(sql(`insert into documentos select (jsonb_populate_record(null::documentos, to_jsonb(d) || jsonb_build_object(
        'id', nextval('documentos_id_seq'), 'numero', ${numero}, 'status', '${status}', 'chave', '${chave}', 'rota_id', null, 'ambiente', 2,
        'empresa_id', ${empresa}, 'empresa_emitente_id', ${emitente ?? `d.empresa_emitente_id`}))).*
        from documentos d where d.id=${cteBase} returning id`));
    const cteId = sql(`insert into ctes select (jsonb_populate_record(null::ctes, to_jsonb(c) || jsonb_build_object('id', nextval('ctes_id_seq'),
        'documento_id', ${id}, 'tipo', ${tipo}))).* from ctes c where c.documento_id=${cteBase} returning id`);
    const [tabela, origem] = complementa ? ['cte_complementares', complementa] : ['cte_substitutos', substitui];
    if (origem)
        sql(`insert into ${tabela} (cte_id, chave_origem, created_at, updated_at) values (${cteId}, '${origem.chave}', now(), now())`);
    return { id, numero, chave };
}
const listar = async (token, documento) => {
    const r = await chamar('GET', `/emissor/documentos?tipo=CTE&termo=${documento.numero}`, { token });
    return r.corpo?.itens?.find(i => i.id === documento.id);
};
const resumo = (vinculos) => (vinculos ?? ['ausente']).map(v => `${v.relacao}:${v.id}:${v.numero}:${v.status}`).sort().join(' | ');
const vinculo = (relacao, documento, status) => `${relacao}:${documento.id}:${documento.numero}:${status}`;
async function confereVinculos(nome, documento, esperado, token = admin) {
    const recebido = resumo((await listar(token, documento))?.vinculos);
    confere(nome, recebido === [...esperado].sort().join(' | '), `recebido "${recebido}"`);
}

console.log('Vínculos entre CT-es na lista de documentos');
const isolado = cte(31, 'AUTORIZADO');
const original = cte(32, 'AUTORIZADO');
const complementar = cte(33, 'AUTORIZADO', { tipo: 1, complementa: original });
const complementarComErro = cte(34, 'ERRO', { tipo: 1, complementa: original });
const substituto = cte(35, 'PROCESSANDO', { tipo: 3, substitui: original });
const deOutraEmpresa = cte(36, 'AUTORIZADO', { tipo: 1, complementa: original, empresa: outraEmpresaId, emitente: outroEmitenteId });

await confereVinculos('CT-e sem vínculo devolve a lista vazia', isolado, []);
await confereVinculos('o complementar aponta o CT-e de origem', complementar, [vinculo('COMPLEMENTA', original, 'AUTORIZADO')]);
await confereVinculos('o complementar com erro também aponta a origem', complementarComErro, [vinculo('COMPLEMENTA', original, 'AUTORIZADO')]);
await confereVinculos('o substituto aponta o CT-e substituído', substituto, [vinculo('SUBSTITUI', original, 'AUTORIZADO')]);
await confereVinculos('o original mostra o complementar autorizado e o substituto, sem o com erro nem o de outra empresa', original,
    [vinculo('COMPLEMENTADO_POR', complementar, 'AUTORIZADO'), vinculo('SUBSTITUIDO_POR', substituto, 'PROCESSANDO')]);
await confereVinculos('a outra empresa não vê o CT-e original desta', deOutraEmpresa, [], outra);

console.log('Vínculos no detalhe');
let r = await chamar('GET', `/emissor/documentos/${original.id}`, { token: admin });
confere('o detalhe do original traz os dois vínculos', r.status === 200 && (r.corpo?.documento ?? r.corpo)?.vinculos?.length === 2, `${r.status} ${texto(r)?.slice(0, 300)}`);
r = await chamar('GET', `/emissor/documentos/${original.id}`, { token: outra });
confere('a outra empresa não abre o detalhe', r.status === 400 || r.status === 404, `${r.status}`);

console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
