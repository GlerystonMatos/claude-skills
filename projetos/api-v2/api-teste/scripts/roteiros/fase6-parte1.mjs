import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-qAt'],
    { input: c, env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();
let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };
async function chamar(metodo, caminho, { token, corpo } = {}) {
    const r = await fetch(API + caminho, { method: metodo, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, tipo, corpo: tipo.includes('json') ? await r.json().catch(() => null) : await r.text() };
}
async function login(u, e, s) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${u}@${e}:${s}`).toString('base64') } });
    return 'Token ' + (await r.json()).usuario.auth_token;
}
const esperar = (ms) => new Promise(resolve => setTimeout(resolve, ms));

let resposta = () => ({ status: 200, corpo: {} });
const emissor = createServer((req, res) => {
    let corpo = '';
    req.on('data', d => corpo += d);
    req.on('end', async () => {
        const caminho = req.url.split('?')[0];
        if (caminho.endsWith('/Login/Autenticar')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ token: 'falso' }));
        }
        const r = resposta(caminho);
        if (r.atraso)
            await esperar(r.atraso);
        res.writeHead(r.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(r.corpo));
    });
});
await new Promise(resolve => emissor.listen(3998, '127.0.0.1', resolve));

const admin = await login('testedocs', 'testedocs', 'testedocs@123');
const app = await login('motorista', 'testedocs', 'testedocs@123');
const empresaId = sql(`select id from empresas where login='testedocs'`);
sql(`update empresas set documentos_habilitado = true where login in ('testedocs', 'outraemp')`);

console.log('Busca por termo');
const comChave = Number(sql(`select count(*) from documentos where empresa_id=${empresaId} and chave is not null`));
let r = await chamar('GET', '/emissor/documentos?termo=nomequenaoexiste&tamanho=50', { token: admin });
confere('nome sem números não traz os documentos que têm chave', r.status === 200 && r.corpo?.total === 0,
    `${r.status} com chave=${comChave} ${JSON.stringify(r.corpo)?.slice(0, 160)}`);
r = await chamar('GET', '/emissor/documentos?termo=%25&tamanho=50', { token: admin });
confere('"%" na busca não vira curinga', r.status === 200 && r.corpo?.total === 0, `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 160)}`);

console.log('Cancelamento: prazo e justificativa');
const cteAutorizado = Number(sql(`select d.id from documentos d where d.empresa_id=${empresaId} and d.tipo='CTE' and d.status='AUTORIZADO' order by d.id limit 1`));
const dataOriginal = sql(`select data from documento_eventos where documento_id=${cteAutorizado} and tipo='AUTORIZACAO' and protocolo is not null order by id desc limit 1`);
r = await chamar('POST', `/emissor/cte/${cteAutorizado}/cancelar`, { token: admin, corpo: { justificativa: 'x'.repeat(256), dataEvento: '2026-12-01T10:00:00' } });
confere('justificativa acima de 255 caracteres é recusada', r.status === 400 && String(r.corpo).includes('15 a 255'), `${r.status} ${r.corpo}`);
sql(`update documento_eventos set data = (now() at time zone 'utc') - interval '8 days' where documento_id=${cteAutorizado} and tipo='AUTORIZACAO' and protocolo is not null`);
r = await chamar('GET', `/emissor/documentos/${cteAutorizado}`, { token: admin });
confere('CT-e autorizado há 8 dias não oferece cancelamento', r.status === 200 && r.corpo?.cancelamentoPermitido === false, `${r.status} ${r.corpo?.cancelamentoPermitido}`);
r = await chamar('POST', `/emissor/cte/${cteAutorizado}/cancelar`, { token: admin, corpo: { justificativa: 'Cancelamento fora do prazo de teste', dataEvento: '2026-12-01T10:00:00' } });
confere('cancelar fora do prazo é recusado antes de ir à SEFAZ', r.status === 400 && String(r.corpo).includes('prazo para cancelar'), `${r.status} ${r.corpo}`);
confere('o CT-e continua autorizado', sql(`select status from documentos where id=${cteAutorizado}`) === 'AUTORIZADO');
sql(`update documento_eventos set data = '${dataOriginal}' where documento_id=${cteAutorizado} and tipo='AUTORIZACAO' and protocolo is not null`);

console.log('Cancelamento repetido');
resposta = () => ({ status: 200, atraso: 1500, corpo: { cancelamento: { cStat: 999, msg: 'Rejeicao de teste' } } });
const [c1, c2] = await Promise.all([
    chamar('POST', `/emissor/cte/${cteAutorizado}/cancelar`, { token: admin, corpo: { justificativa: 'Cancelamento simultaneo de teste', dataEvento: '2026-12-01T10:00:00' } }),
    esperar(300).then(() => chamar('POST', `/emissor/cte/${cteAutorizado}/cancelar`, { token: admin, corpo: { justificativa: 'Cancelamento simultaneo de teste', dataEvento: '2026-12-01T10:00:00' } }))
]);
confere('o segundo clique em cancelar é recusado enquanto o primeiro está em andamento',
    [c1, c2].some(x => x.status === 400 && String(typeof x.corpo === 'string' ? x.corpo : JSON.stringify(x.corpo)).includes('sendo cancelado')),
    `${c1.status} ${JSON.stringify(c1.corpo)?.slice(0, 120)} / ${c2.status} ${JSON.stringify(c2.corpo)?.slice(0, 120)}`);
confere('depois da recusa da SEFAZ o CT-e volta a autorizado', sql(`select status from documentos where id=${cteAutorizado}`) === 'AUTORIZADO');

console.log('Emissão sem resposta do emissor');
const cteComFormulario = Number(sql(`select id from documentos where empresa_id=${empresaId} and tipo='CTE' and length(json_formulario) > 200 order by id desc limit 1`));
const romaneioLivre = Number(sql(`select ro.id from romaneios ro join rotas rt on rt.id=ro.rota_id where rt.empresa_id=${empresaId}
    and not exists (select 1 from documentos_romaneios dr join documentos d on d.id=dr.documento_id where dr.romaneio_id=ro.id and d.status not in ('CANCELADO','NAO_UTILIZADO'))
    order by ro.id desc limit 1`));
const formulario = JSON.parse(execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-qAt'],
    { input: `select json_formulario from documentos where id=${cteComFormulario}`, env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim());
formulario.romaneioId = romaneioLivre;
resposta = () => ({ status: 504, atraso: 1500, corpo: { message: 'O emissor de documentos não respondeu a tempo.' } });
const [e1, e2] = await Promise.all([
    chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: formulario }),
    esperar(300).then(() => chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: formulario }))
]);
const recusaDuplicada = [e1, e2].find(x => x.status === 400 && String(typeof x.corpo === 'string' ? x.corpo : JSON.stringify(x.corpo)).includes('já tem o CT-e'));
confere('dois cliques em emitir para o mesmo romaneio geram um CT-e só', !!recusaDuplicada
    && Number(sql(`select count(*) from documentos_romaneios dr join documentos d on d.id=dr.documento_id where dr.romaneio_id=${romaneioLivre}`)) === 1,
    `${e1.status} ${JSON.stringify(e1.corpo)?.slice(0, 120)} / ${e2.status} ${JSON.stringify(e2.corpo)?.slice(0, 120)}`);
const semResposta = Number(sql(`select d.id from documentos d join documentos_romaneios dr on dr.documento_id=d.id where dr.romaneio_id=${romaneioLivre}`));
confere('sem resposta do emissor o CT-e fica pendente (pode ter sido autorizado), não com erro',
    sql(`select status from documentos where id=${semResposta}`) === 'PENDENTE', sql(`select status from documentos where id=${semResposta}`));
confere('a tentativa explica que pode ter sido autorizado e como recuperar',
    sql(`select mensagem_retorno from documento_eventos where documento_id=${semResposta} order by id desc limit 1`).includes('Reenviar sem alterar'));
r = await chamar('POST', `/emissor/cte/${semResposta}/nao-utilizado`, { token: admin, corpo: { motivo: 'Tentativa de descartar sem confirmar' } });
confere('documento sem resposta não pode ser marcado como não utilizado', r.status === 400 && String(r.corpo).includes('pode ter sido autorizado'), `${r.status} ${r.corpo}`);

console.log('Reenvio repetido');
sql(`update documentos set updated_at = (now() at time zone 'utc') - interval '10 minutes' where id=${semResposta}`);
resposta = () => ({ status: 200, atraso: 1500, corpo: { envio: { cStat: 100, msg: 'Autorizado' }, retorno: { chaveDFe: '2'.repeat(44), cStat: 100, protocolo: '323260000099999', dhRecbto: '2026-12-01T10:00:00' } } });
const [r1, r2] = await Promise.all([
    chamar('POST', `/emissor/cte/${semResposta}/reenviar`, { token: admin, corpo: formulario }),
    esperar(300).then(() => chamar('POST', `/emissor/cte/${semResposta}/reenviar`, { token: admin, corpo: formulario }))
]);
confere('o segundo reenvio simultâneo é recusado', [r1, r2].some(x => x.status === 400 && String(typeof x.corpo === 'string' ? x.corpo : JSON.stringify(x.corpo)).includes('sendo')),
    `${r1.status} ${JSON.stringify(r1.corpo)?.slice(0, 120)} / ${r2.status} ${JSON.stringify(r2.corpo)?.slice(0, 120)}`);
confere('o reenvio recupera a autorização', sql(`select status from documentos where id=${semResposta}`) === 'AUTORIZADO', sql(`select status from documentos where id=${semResposta}`));

console.log('Encerramento manual');
const mdfeAberto = sql(`select id || '|' || chave from documentos where empresa_id=${empresaId} and tipo='MDFE' and status='AUTORIZADO' and chave is not null order by id limit 1`);
const [mdfeId, mdfeChave] = mdfeAberto.split('|');
const encerrar = { chave: mdfeChave, protocolo: '358260000000001', codigoMunicipioEncerramento: '2304400', dataEvento: '2026-12-01T10:00:00' };
resposta = () => ({ status: 200, corpo: { encerramento: { cStat: 609, msg: 'Rejeicao: MDF-e ja encerrado' } } });
r = await chamar('POST', '/emissor/mdfe/encerrar-manual', { token: admin, corpo: encerrar });
confere('rejeição da SEFAZ no encerramento manual volta como erro com o código', r.status === 400 && r.corpo?.cStat === 609 && String(r.corpo?.rejeicao).includes('encerrado'),
    `${r.status} ${JSON.stringify(r.corpo)}`);
confere('o MDF-e do sistema continua autorizado', sql(`select status from documentos where id=${mdfeId}`) === 'AUTORIZADO');
resposta = () => ({ status: 400, corpo: { message: 'Campo chave invalido' } });
r = await chamar('POST', '/emissor/mdfe/encerrar-manual', { token: admin, corpo: encerrar });
confere('erro do emissor mostra a mensagem dele', r.status === 400 && String(r.corpo).includes('Campo chave invalido'), `${r.status} ${r.corpo}`);
resposta = () => ({ status: 200, corpo: { encerramento: { cStat: 135, msg: 'Evento registrado', xMotivo: 'Evento registrado e vinculado', nProt: '358260000077777' } } });
r = await chamar('POST', '/emissor/mdfe/encerrar-manual', { token: admin, corpo: encerrar });
confere('encerramento aceito responde 200', r.status === 200, `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 160)}`);
confere('o MDF-e do sistema passa a encerrado com o evento e o protocolo',
    sql(`select d.status || '|' || e.protocolo from documentos d join documento_eventos e on e.documento_id=d.id and e.tipo='ENCERRAMENTO' where d.id=${mdfeId} order by e.id desc limit 1`) === 'ENCERRADO|358260000077777');

console.log('Exportação para a contabilidade');
const dia = sql(`select to_char((data at time zone 'utc') at time zone 'America/Fortaleza', 'YYYY-MM-DD') from documento_eventos where documento_id=${mdfeId} and tipo='AUTORIZACAO' and protocolo is not null order by id desc limit 1`);
const exportar = await fetch(`${API}/emissor/documentos/exportar/${empresaId}?inicio=${encodeURIComponent(dia + 'T00:00:00-03:00')}&fim=${encodeURIComponent(dia + 'T23:59:59-03:00')}`, { headers: { Authorization: admin } });
const zip = Buffer.from(await exportar.arrayBuffer()).toString('latin1');
confere('o MDF-e encerrado entra na exportação', exportar.status === 200 && zip.includes(mdfeChave), `${exportar.status} ${dia}`);

console.log('Não encerrados na SEFAZ');
const segunda = '3'.repeat(44);
resposta = () => ({ status: 200, corpo: { naoEncerrados: { cStat: 112, resposta: JSON.stringify([{ chaveMdfe: '4'.repeat(44), protocoloMdfe: '358260000000010' }, { chaveMdfe: segunda, protocoloMdfe: '358260000000011' }]),
    naoEncerrados002: { chMDFe: '4'.repeat(44), nProt: '358260000000010' } } } });
r = await chamar('GET', '/emissor/mdfe/consulta-nao-encerrados', { token: admin });
const lista = Array.isArray(r.corpo) ? r.corpo : (r.corpo?.naoEncerrados ?? r.corpo?.itens ?? []);
confere('a lista traz todos os MDF-e não encerrados, não só o primeiro', r.status === 200 && JSON.stringify(r.corpo).includes(segunda), `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 200)}`);

console.log('Inscrição estadual');
r = await chamar('POST', '/emissor/participantes', { token: admin, corpo: { cnpjCpf: '04252011000110', nome: 'Contribuinte sem IE', papelTomador: 'CONTRIBUINTE_ICMS', ativo: true } });
confere('contribuinte do ICMS sem inscrição estadual é recusado no campo', r.status === 422 && r.corpo?.inscricaoEstadual, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Veículos para os formulários e permissões de leitura');
r = await chamar('GET', '/frota/veiculos/opcoes', { token: admin });
const totalVeiculos = Number(sql(`select count(*) from veiculos where empresa_id=${empresaId}`));
confere('lista de opções traz todos os veículos da empresa', r.status === 200 && r.corpo?.veiculos?.length === totalVeiculos, `${r.status} ${r.corpo?.veiculos?.length}/${totalVeiculos}`);
r = await chamar('GET', '/frota/veiculos/opcoes', { token: app });
confere('usuário do app não lista as opções', r.status === 403, `${r.status}`);

const perfilCancelar = sql(`insert into perfils (descricao, empresa_id, created_at, updated_at, role_base)
    values ('Só cancelar', ${empresaId}, now(), now(), 'ADMIN_USER') returning id`);
sql(`insert into perfil_permissoes (perfil_id, permissao_id, created_at, updated_at) select ${perfilCancelar}, id, now(), now() from permissoes where nome = 'CANCELAR_DOCUMENTO'`);
sql(`insert into usuarios (id, login, senha, nome, ativo, administrador_narota, empresa_id, perfil_id, created_at, updated_at)
     select (select greatest(max(id), 100000) + 1 from usuarios), 'socancelar', u.senha, 'Só cancelar', true, false, u.empresa_id, ${perfilCancelar}, now(), now()
       from usuarios u where u.login='testedocs' and u.empresa_id=${empresaId}`);
const soCancelar = await login('socancelar', 'testedocs', 'testedocs@123');
r = await chamar('GET', '/emissor/documentos', { token: soCancelar });
confere('perfil só com cancelar consegue listar os documentos', r.status === 200, `${r.status}`);

const perfilEmitir = sql(`insert into perfils (descricao, empresa_id, created_at, updated_at, role_base)
    values ('Só emitir CT-e', ${empresaId}, now(), now(), 'ADMIN_USER') returning id`);
sql(`insert into perfil_permissoes (perfil_id, permissao_id, created_at, updated_at) select ${perfilEmitir}, id, now(), now() from permissoes where nome = 'EMITIR_CTE'`);
sql(`insert into usuarios (id, login, senha, nome, ativo, admin, administrador_narota, empresa_id, perfil_id, created_at, updated_at)
     select (select greatest(max(id), 100000) + 1 from usuarios), 'soemitir', u.senha, 'Só emitir', true, true, false, u.empresa_id, ${perfilEmitir}, now(), now()
       from usuarios u where u.login='testedocs' and u.empresa_id=${empresaId}`);
const soEmitir = await login('soemitir', 'testedocs', 'testedocs@123');
const rotaDaEmpresa = sql(`select id from rotas where empresa_id=${empresaId} order by id limit 1`);
r = await chamar('GET', `/rotas/${rotaDaEmpresa}`, { token: soEmitir });
confere('perfil só com emitir CT-e abre a rota para continuar a emissão', r.status === 200, `${r.status}`);
r = await chamar('GET', '/frota/veiculos/opcoes', { token: soEmitir });
confere('perfil só com emitir CT-e lista os veículos dos formulários', r.status === 200, `${r.status}`);

console.log('Resumo com erros por tipo');
r = await chamar('GET', '/emissor/documentos/resumo', { token: admin });
const errosPorTipo = sql(`select count(*) filter (where tipo='CTE') || '|' || count(*) filter (where tipo='MDFE') from documentos
    where empresa_id=${empresaId} and (status='ERRO' or (status='PENDENTE' and updated_at < (now() at time zone 'utc') - interval '3 minutes'))`);
confere('resumo separa os erros de CT-e e de MDF-e e soma no total', r.status === 200
    && `${r.corpo?.cteComErro}|${r.corpo?.mdfeComErro}` === errosPorTipo && r.corpo?.comErro === r.corpo?.cteComErro + r.corpo?.mdfeComErro,
    `${r.status} ${JSON.stringify(r.corpo)} banco=${errosPorTipo}`);

emissor.close();
console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
