import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-Atc', c],
    { env: process.env, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();
let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };
async function chamar(metodo, caminho, { token, corpo } = {}) {
    const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, corpo: tipo.includes('json') ? await r.json().catch(() => null) : await r.text() };
}
async function login(u, e, s) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${u}@${e}:${s}`).toString('base64') } });
    return 'Token ' + (await r.json()).usuario.auth_token;
}
const admin = await login('testedocs', 'testedocs', 'testedocs@123');
const app = await login('motorista', 'testedocs', 'testedocs@123');
const outra = await login('outraemp', 'outraemp', 'outraemp@123');
const empresaId = sql(`select id from empresas where login='testedocs'`);
sql(`update empresas set documentos_habilitado = true where login in ('testedocs', 'outraemp')`);

console.log('Marcar como não utilizado');
const cteErro = Number(sql(`select id from documentos where empresa_id=${empresaId} and tipo='CTE' and status <> 'AUTORIZADO' order by id limit 1`));
sql(`update documentos set status='ERRO' where id=${cteErro}; delete from documento_eventos where documento_id=${cteErro} and protocolo is not null`);
const romaneioDoCte = sql(`select romaneio_id from documentos_romaneios where documento_id=${cteErro} limit 1`);
const pendenciasAntes = Number((await chamar('GET', '/emissor/documentos/pendencias', { token: admin })).corpo?.comErro);
const motivo = { motivo: 'Número consumido por um envio rejeitado sem conserto' };

let r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: app, corpo: motivo });
confere('usuário sem permissão de emitir recebe 403', r.status === 403, `${r.status}`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: outra, corpo: motivo });
confere('outra empresa não acha o documento', r.status === 400 && String(r.corpo).includes('não encontrado'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/mdfe/${cteErro}/nao-utilizado`, { token: admin, corpo: motivo });
confere('endpoint do MDF-e recusa um CT-e', r.status === 400 && String(r.corpo).includes('não é um MDF-e'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: admin, corpo: { motivo: 'curto' } });
confere('motivo curto dá erro no campo', r.status === 422 && JSON.stringify(r.corpo).includes('motivo'), `${r.status} ${JSON.stringify(r.corpo)}`);
const cteAutorizado = Number(sql(`select id from documentos where empresa_id=${empresaId} and tipo='CTE' and status='AUTORIZADO' order by id limit 1`));
r = await chamar('POST', `/emissor/cte/${cteAutorizado}/nao-utilizado`, { token: admin, corpo: motivo });
confere('documento autorizado não pode ser marcado', r.status === 400 && String(r.corpo).includes('nunca foi autorizado'), `${r.status} ${JSON.stringify(r.corpo)}`);

sql(`insert into documento_eventos (documento_id, tipo, protocolo, data, created_at, updated_at) values (${cteErro}, 'AUTORIZACAO', '323260000000001', now(), now(), now())`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: admin, corpo: motivo });
confere('com erro mas já autorizado antes, também é recusado', r.status === 400, `${r.status}`);
sql(`delete from documento_eventos where documento_id=${cteErro} and protocolo='323260000000001'`);

sql(`update documentos set status='PENDENTE', updated_at=(now() at time zone 'utc') where id=${cteErro}`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: admin, corpo: motivo });
confere('envio pendente recente é recusado', r.status === 400, `${r.status}`);
sql(`update documentos set updated_at=(now() at time zone 'utc') - interval '10 minutes' where id=${cteErro}`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: admin, corpo: motivo });
confere('envio travado sem resposta pede reenvio antes', r.status === 400 && String(r.corpo).includes('pode ter sido autorizado'), `${r.status} ${JSON.stringify(r.corpo)}`);
sql(`update documentos set status='ERRO' where id=${cteErro}`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: admin, corpo: motivo });
confere('documento com erro é marcado como não utilizado', r.status === 200 && r.corpo?.status === 'NAO_UTILIZADO'
    && r.corpo?.eventos?.some(e => e.tipo === 'NAO_UTILIZADO' && e.motivo === motivo.motivo), `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 300)}`);
confere('fica gravado no banco com o evento', sql(`select d.status || '|' || count(e.id) from documentos d join documento_eventos e on e.documento_id=d.id and e.tipo='NAO_UTILIZADO' where d.id=${cteErro} group by d.status`) === 'NAO_UTILIZADO|1');
r = await chamar('POST', `/emissor/cte/${cteErro}/reenviar`, { token: admin, corpo: {} });
confere('documento não utilizado não pode ser reenviado', r.status === 400, `${r.status}`);
r = await chamar('POST', `/emissor/cte/${cteErro}/nao-utilizado`, { token: admin, corpo: motivo });
confere('não marca duas vezes', r.status === 400, `${r.status}`);
const pendenciasDepois = Number((await chamar('GET', '/emissor/documentos/pendencias', { token: admin })).corpo?.comErro);
confere('sai da contagem de pendências', pendenciasDepois === pendenciasAntes - 1, `${pendenciasAntes} -> ${pendenciasDepois}`);
if (romaneioDoCte) {
    const rotaDoCte = sql(`select rota_id from romaneios where id=${romaneioDoCte}`);
    r = await chamar('GET', `/emissor/cte/sugestoes?rotaId=${rotaDoCte}`, { token: admin });
    const linha = r.corpo?.find?.(s => s.romaneioId === Number(romaneioDoCte));
    confere('o romaneio fica livre para um CT-e novo', r.status === 200 && linha && !linha.documento, `${r.status} ${JSON.stringify(linha)?.slice(0, 200)}`);
}

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
