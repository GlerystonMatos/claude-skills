import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const filtro = readFileSync(`${process.env.API_V2}/src/main/java/br/com/narota/api/config/security/NaRotaAuthorizationFilter.java`, 'utf8');
const MASTER = filtro.match(/equals\("(Token [^"]+)"\)/)[1];

const sql = (comando) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-Atc', comando],
    { env: { ...process.env, PGCLIENTENCODING: 'UTF8' }, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();

let ok = 0, falhas = 0;
function confere(nome, condicao, detalhe = '') {
    if (condicao) { ok++; console.log(`  ok    ${nome}`); }
    else { falhas++; console.log(`  FALHA ${nome} ${detalhe}`); }
}

async function chamar(metodo, caminho, { token, corpo, bruto } = {}) {
    const resposta = await fetch(API + caminho, {
        method: metodo,
        headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: token } : {}) },
        body: corpo === undefined ? undefined : JSON.stringify(corpo)
    });
    const tipo = resposta.headers.get('content-type') || '';
    const corpoResposta = bruto ? Buffer.from(await resposta.arrayBuffer())
        : tipo.includes('json') ? await resposta.json().catch(() => null) : await resposta.text();
    return { status: resposta.status, corpo: corpoResposta, tipo, disposicao: resposta.headers.get('content-disposition') };
}

async function login(usuario, empresa, senha) {
    const basic = Buffer.from(`${usuario}@${empresa}:${senha}`).toString('base64');
    const r = await fetch(`${API}/token`, { headers: { Authorization: `Basic ${basic}` } });
    const corpo = await r.json();
    const t = corpo?.usuario?.auth_token || corpo?.usuario?.token || corpo?.token || corpo?.usuario_token?.token || JSON.stringify(corpo).match(/"token"\s*:\s*"([^"]+)"/)?.[1];
    return `Token ${t}`;
}

async function criarEmpresa(login) {
    const r = await chamar('POST', '/empresas', { token: MASTER, corpo: { empresa: { nome: `Teste ${login}`, login, email: `${login}@teste.local`, cnpj: login === 'testedocs' ? '11222333000181' : '11444777000161' } } });
    return r.corpo?.empresa?.id ?? Number(sql(`select id from empresas where login='${login}'`));
}

console.log('Preparação');
sql(`delete from documento_eventos where documento_id in (select id from documentos where empresa_id in (select id from empresas where login in ('testedocs','outraemp')));
     delete from documentos where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from autorizados_xml where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from participante_enderecos where participante_id in (select id from participantes where empresa_id in (select id from empresas where login in ('testedocs','outraemp')));
     delete from participantes where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from certificados where empresa_emitente_id in (select id from empresas_emitentes where empresa_id in (select id from empresas where login in ('testedocs','outraemp')));
     delete from numeracao_documentos where empresa_emitente_id in (select id from empresas_emitentes where empresa_id in (select id from empresas where login in ('testedocs','outraemp')));
     delete from empresas_emitentes where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from rotas where codigo = 'RT-TESTE-1';
     update empresas set documentos_habilitado = false where login in ('testedocs','outraemp');`);
const empresaId = await criarEmpresa('testedocs');
const outraEmpresaId = await criarEmpresa('outraemp');
confere('empresas criadas pelo fluxo normal', empresaId > 0 && outraEmpresaId > 0, `${empresaId}/${outraEmpresaId}`);
const admin = await login('testedocs', 'testedocs', 'testedocs@123');

sql(`insert into usuarios (id, login, senha, nome, ativo, administrador_narota, empresa_id, perfil_id, created_at, updated_at)
     select (select max(id) + 1 from usuarios), 'motorista', u.senha, 'Motorista Teste', true, false, u.empresa_id,
            (select id from perfils where empresa_id=u.empresa_id and role_base='APP_USER'), (now() at time zone 'utc'), (now() at time zone 'utc')
       from usuarios u where u.login='testedocs' and u.empresa_id=${empresaId}
       and not exists (select 1 from usuarios m where m.login='motorista' and m.empresa_id=${empresaId})`);
const app = await login('motorista', 'testedocs', 'testedocs@123');

console.log('Chave por empresa e permissões');
let r = await chamar('GET', '/empresas/minha', { token: admin });
confere('/empresas/minha traz documentosHabilitado=false', r.corpo?.empresa?.documentosHabilitado === false, JSON.stringify(r.corpo).slice(0, 200));
r = await chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: {} });
confere('emitir CT-e bloqueado sem documentos habilitados', r.status === 400 && String(r.corpo).includes('não está habilitada'), `${r.status} ${r.corpo}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: {} });
confere('emitir MDF-e bloqueado sem documentos habilitados', r.status === 400 && String(r.corpo).includes('não está habilitada'), `${r.status} ${r.corpo}`);
r = await chamar('GET', '/emissor/documentos', { token: app });
confere('usuário do app sem permissão recebe 403 na listagem', r.status === 403, `${r.status}`);
r = await chamar('POST', '/emissor/cte/emitir', { token: app, corpo: {} });
confere('usuário do app sem permissão recebe 403 ao emitir', r.status === 403, `${r.status}`);
r = await chamar('POST', '/emissor/participantes', { token: app, corpo: {} });
confere('usuário do app sem permissão recebe 403 nos cadastros', r.status === 403, `${r.status}`);

sql(`update empresas set documentos_habilitado = true where id = ${empresaId}`);
r = await chamar('GET', '/empresas/minha', { token: admin });
confere('/empresas/minha traz documentosHabilitado=true depois de liberar', r.corpo?.empresa?.documentosHabilitado === true);

console.log('Dados de teste (emitente, rota, documentos)');
const cidadeId = sql(`select id from cidades where codigo_municipio='2304400' limit 1`) || sql(`select id from cidades limit 1`);
const emitenteId = sql(`insert into empresas_emitentes (empresa_id, razao_social, tipo_pessoa, cnpj_cpf, codigo_regime_tributario, serie_cte, serie_mdfe,
    tipo_emissao_padrao, tipo_ambiente, cidade_id, logradouro, bairro, created_at, updated_at)
    values (${empresaId}, 'Emitente Teste', 'JURIDICA', '11222333000181', 1, 1, 1, 1, 2, ${cidadeId}, 'Rua A', 'Centro', (now() at time zone 'utc'), (now() at time zone 'utc')) returning id`);
const outroEmitente = sql(`insert into empresas_emitentes (empresa_id, razao_social, tipo_pessoa, cnpj_cpf, codigo_regime_tributario, serie_cte, serie_mdfe,
    tipo_emissao_padrao, tipo_ambiente, cidade_id, logradouro, bairro, created_at, updated_at)
    values (${outraEmpresaId}, 'Outro', 'JURIDICA', '11444777000161', 1, 1, 1, 1, 2, ${cidadeId}, 'Rua B', 'Centro', (now() at time zone 'utc'), (now() at time zone 'utc')) returning id`);
let semUuid = await chamar('GET', '/emissor/mdfe/consulta-nao-encerrados', { token: admin });
confere('emitente sem cadastro no emissor devolve mensagem clara', semUuid.status === 400 && String(semUuid.corpo).includes('ainda não está cadastrado'), `${semUuid.status} ${semUuid.corpo}`);
sql(`update empresas_emitentes set empresa_emissor_id = gen_random_uuid() where id = ${emitenteId}`);
const rotaId = sql(`insert into rotas (id, empresa_id, codigo, emissao, comecar_em, origem, created_at, updated_at)
    values (nextval('rotas_id_seq2'), ${empresaId}, 'RT-TESTE-1', (now() at time zone 'utc'), (now() at time zone 'utc'), 'PAINEL', (now() at time zone 'utc'), (now() at time zone 'utc')) returning id`);

const xml = '<cteProc><CTe>autorizado</CTe></cteProc>';
const retornoOk = JSON.stringify({ envio: { cStat: 100, msg: 'ok', xml }, retorno: { cStat: 100, protocolo: '135000000000001' } }).replace(/'/g, "''");
function documento(tipo, numero, status, extras = '') {
    return sql(`insert into documentos (empresa_id, empresa_emitente_id, tipo, modelo, serie, numero, chave, status, ambiente, tipo_emissao, data_emissao,
        created_at, updated_at, json_formulario, rota_id) values (${empresaId}, ${emitenteId}, '${tipo}', ${tipo === 'CTE' ? 57 : 58}, 1, ${numero}, ${extras || 'null'}, '${status}', 2, 1,
        (now() at time zone 'utc'), (now() at time zone 'utc'), (now() at time zone 'utc'), '{"romaneioId":null}', ${rotaId}) returning id`);
}
const cteErro = documento('CTE', 1, 'ERRO');
sql(`insert into documento_eventos (documento_id, tipo, codigo_retorno, mensagem_retorno, created_at, updated_at) values (${cteErro}, 'AUTORIZACAO', '539', 'Rejeicao: Duplicidade de CT-e', (now() at time zone 'utc'), (now() at time zone 'utc'))`);
const cteOk = documento('CTE', 2, 'AUTORIZADO', `'23261111222333000181570010000000021000000027'`);
sql(`insert into documento_eventos (documento_id, tipo, mensagem_retorno, created_at, updated_at) values (${cteOk}, 'AUTORIZACAO', 'falha anterior', (now() at time zone 'utc') - interval '1 hour', (now() at time zone 'utc'))`);
sql(`insert into documento_eventos (documento_id, tipo, protocolo, data, codigo_retorno, mensagem_retorno, json_retorno, created_at, updated_at)
     values (${cteOk}, 'AUTORIZACAO', '135000000000001', (now() at time zone 'utc'), '100', 'Autorizado', '${retornoOk}', (now() at time zone 'utc'), (now() at time zone 'utc'))`);
const cteTravado = documento('CTE', 3, 'PENDENTE');
sql(`update documentos set updated_at = (now() at time zone 'utc') - interval '10 minutes' where id = ${cteTravado}`);
const ctePendenteRecente = documento('CTE', 4, 'PENDENTE');
const mdfeOk = documento('MDFE', 1, 'AUTORIZADO', `'23261111222333000181580010000000011000000016'`);
sql(`insert into documento_eventos (documento_id, tipo, protocolo, data, json_retorno, created_at, updated_at) values (${mdfeOk}, 'AUTORIZACAO', '935000000000001', (now() at time zone 'utc'), '${retornoOk}', (now() at time zone 'utc'), (now() at time zone 'utc'))`);
const docOutraEmpresa = sql(`insert into documentos (empresa_id, empresa_emitente_id, tipo, modelo, serie, numero, status, ambiente, tipo_emissao, data_emissao, created_at, updated_at)
    values (${outraEmpresaId}, ${outroEmitente}, 'CTE', 57, 1, 99, 'ERRO', 2, 1, (now() at time zone 'utc'), (now() at time zone 'utc'), (now() at time zone 'utc')) returning id`);

console.log('Listagem, resumo e detalhe');
r = await chamar('GET', '/emissor/documentos?tipo=CTE', { token: admin });
confere('lista só os CT-e da empresa (4)', r.status === 200 && r.corpo.total === 4, JSON.stringify(r.corpo).slice(0, 300));
const linhaErro = r.corpo.itens?.find(i => i.id == cteErro);
confere('linha com erro traz a última rejeição e a rota', linhaErro?.ultimoCodigoRetorno === '539' && linhaErro?.rotaCodigo === 'RT-TESTE-1');
confere('PENDENTE antigo vem como envio interrompido', r.corpo.itens?.find(i => i.id == cteTravado)?.envioTravado === true);
confere('PENDENTE recente não vem como interrompido', r.corpo.itens?.find(i => i.id == ctePendenteRecente)?.envioTravado === false);
r = await chamar('GET', '/emissor/documentos?comErro=true', { token: admin });
confere('filtro "com erro" traz ERRO + PENDENTE interrompido (2)', r.corpo?.total === 2, JSON.stringify(r.corpo?.itens?.map(i => i.numero)));
r = await chamar('GET', '/emissor/documentos?termo=RT-TESTE', { token: admin });
confere('busca pelo código da rota', r.corpo?.total === 5, `${r.corpo?.total}`);
r = await chamar('GET', `/emissor/documentos?rotaId=${rotaId}&tipo=MDFE`, { token: admin });
confere('filtro por rota encontra o MDF-e (vínculo rota_id)', r.corpo?.total === 1);
r = await chamar('GET', '/emissor/documentos?pagina=0&tamanho=2', { token: admin });
confere('paginação respeita o tamanho', r.corpo?.itens?.length === 2 && r.corpo?.total === 5);
r = await chamar('GET', '/emissor/documentos/resumo', { token: admin });
confere('resumo conta autorizados e com erro', r.corpo?.cteAutorizados === 1 && r.corpo?.mdfeAutorizados === 1 && r.corpo?.comErro === 2, JSON.stringify(r.corpo));
r = await chamar('GET', '/emissor/documentos/pendencias', { token: admin });
confere('contador do menu = 2', r.corpo?.comErro === 2);
r = await chamar('GET', `/emissor/documentos/${cteErro}`, { token: admin });
confere('detalhe do CT-e com erro permite reenvio', r.status === 200 && r.corpo.reenvioPermitido === true && r.corpo.cancelamentoPermitido === false);
r = await chamar('GET', `/emissor/documentos/${cteOk}`, { token: admin });
confere('detalhe do autorizado: 2 tentativas no histórico, XML disponível', r.corpo?.eventos?.length === 2 && r.corpo?.xmlDisponivel === true && r.corpo?.reenvioPermitido === false);
r = await chamar('GET', `/emissor/documentos/${docOutraEmpresa}`, { token: admin });
confere('documento de outra empresa não aparece', r.status === 400 && String(r.corpo).includes('não encontrado'), `${r.status}`);

console.log('Arquivos');
r = await chamar('GET', `/emissor/documentos/${cteOk}/xml`, { token: admin, bruto: true });
confere('XML autorizado (tentativa com protocolo)', r.status === 200 && r.corpo.toString() === xml && r.disposicao?.includes('.xml'), `${r.status} ${r.corpo}`);
r = await chamar('GET', `/emissor/documentos/${cteErro}/xml`, { token: admin });
confere('XML de documento com erro é recusado', r.status === 400);
r = await chamar('GET', `/emissor/documentos/${cteOk}/pdf`, { token: admin });
confere('PDF com emissor/gerador fora do ar devolve mensagem clara', r.status === 400 && /não respondeu/.test(String(r.corpo)), `${r.status} ${r.corpo}`);
r = await chamar('GET', `/emissor/documentos/xmls?ids=${cteOk},${mdfeOk},${cteErro},${docOutraEmpresa}`, { token: admin, bruto: true });
confere('ZIP dos selecionados só com os autorizados da empresa', r.status === 200 && r.corpo.subarray(0, 2).toString() === 'PK');

console.log('Correção e reenvio');
r = await chamar('GET', `/emissor/cte/${cteErro}/edicao`, { token: admin });
confere('edição devolve o conteúdo guardado', r.status === 200 && r.corpo && 'romaneioId' in r.corpo, JSON.stringify(r.corpo));
r = await chamar('GET', `/emissor/mdfe/${cteErro}/edicao`, { token: admin });
confere('edição recusa tipo errado', r.status === 400);
r = await chamar('POST', `/emissor/cte/${cteOk}/reenviar`, { token: admin, corpo: {} });
confere('reenviar autorizado é recusado', r.status === 400 && String(r.corpo).includes('com erro'), `${r.status} ${r.corpo}`);
r = await chamar('POST', `/emissor/cte/${ctePendenteRecente}/reenviar`, { token: admin, corpo: {} });
confere('reenviar PENDENTE recente é recusado (pode estar em envio)', r.status === 400 && String(r.corpo).includes('ainda está sendo enviado'), `${r.status} ${r.corpo}`);
r = await chamar('POST', `/emissor/cte/${docOutraEmpresa}/reenviar`, { token: admin, corpo: {} });
confere('reenviar documento de outra empresa é recusado', r.status === 400 && String(r.corpo).includes('não encontrado'));

console.log('Eventos com emissor fora do ar');
r = await chamar('POST', `/emissor/cte/${cteOk}/cancelar`, { token: admin, corpo: { justificativa: 'curta', dataEvento: '2026-11-30T10:00:00' } });
confere('cancelamento com justificativa curta é recusado', r.status === 400 && String(r.corpo).includes('15 a 255 caracteres'));
r = await chamar('POST', `/emissor/cte/${cteOk}/cancelar`, { token: admin, corpo: { justificativa: 'Cancelamento de teste automatizado', dataEvento: '2026-11-30T10:00:00' } });
confere('cancelamento com emissor fora do ar falha', r.status === 400, `${r.status}`);
confere('CT-e continua AUTORIZADO depois da falha no cancelamento', sql(`select status from documentos where id=${cteOk}`) === 'AUTORIZADO', sql(`select status from documentos where id=${cteOk}`));
r = await chamar('POST', `/emissor/mdfe/${mdfeOk}/encerrar`, { token: admin, corpo: { codigoMunicipioEncerramento: '2304400', dataEvento: '2026-11-30T10:00:00' } });
confere('encerramento com emissor fora do ar falha', r.status === 400);
confere('MDF-e continua AUTORIZADO depois da falha no encerramento', sql(`select status from documentos where id=${mdfeOk}`) === 'AUTORIZADO', sql(`select status from documentos where id=${mdfeOk}`));
confere('a tentativa de cancelamento fica no histórico com o motivo da falha',
    sql(`select count(*) from documento_eventos where documento_id=${cteOk} and tipo='CANCELAMENTO' and mensagem_retorno is not null`) === '1');
r = await chamar('GET', '/emissor/mdfe/consulta-nao-encerrados', { token: admin });
confere('não encerrados com emissor fora do ar devolve mensagem clara', r.status === 400 && /não respondeu/.test(String(r.corpo)), `${r.status} ${String(r.corpo).slice(0, 160)}`);

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
