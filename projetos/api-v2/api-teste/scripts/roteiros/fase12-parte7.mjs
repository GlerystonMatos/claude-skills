import { execFileSync } from 'node:child_process';

const API = process.env.API || 'http://localhost:3999';
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-qAt', '-v', 'ON_ERROR_STOP=1'],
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
const outra = await entrar('outraemp@outraemp', 'outraemp@123');
confere('login das duas empresas', !!admin && !!outra);
const emitenteId = Number(sql(`select id from empresas_emitentes where empresa_id=${empresaId} order by id limit 1`));
const execucao = Date.now() % 100000;
const chave = (numero, modelo = '57') => `23261211222333000181${modelo}001${String(numero).padStart(9, '0')}1${String(numero).padStart(8, '0')}0`.slice(0, 44);

console.log('RENAVAM e chassi únicos por empresa');
sql(`delete from veiculos_complemento where veiculo_id in (select id from veiculos where placa like 'TST7%' or placa like 'OUT7%');
     delete from veiculos where placa like 'TST7%' or placa like 'OUT7%';`);
const modelo = sql(`select id || ',' || marca_veiculo_id from modelos_veiculos limit 1`).split(',').map(Number);
const tipoId = Number(sql(`select id from tipos_veiculos limit 1`));
const renavam = String(90000000000 + execucao);
const chassi = `9BWZZZ377VT${String(execucao).padStart(6, '0')}`;
const veiculo = (placa) => ({ veiculo: { placa, marca_id: modelo[1], modelo_id: modelo[0], tipo_id: tipoId, situacao_veiculo: 'ATIVO', renavam, chassi } });
const sufixo = String(execucao).padStart(5, '0').slice(-2);
let r = await chamar('POST', '/frota/veiculos', { token: outra, corpo: veiculo(`OUT7A${sufixo}`) });
confere('outra empresa cadastra o veículo', r.status === 200 || r.status === 201, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('POST', '/frota/veiculos', { token: admin, corpo: veiculo(`TST7A${sufixo}`) });
confere('o mesmo RENAVAM e chassi são aceitos em outra empresa', r.status === 200 || r.status === 201, `${r.status} ${texto(r)?.slice(0, 200)}`);
r = await chamar('POST', '/frota/veiculos', { token: admin, corpo: veiculo(`TST7B${sufixo}`) });
confere('na mesma empresa o RENAVAM repetido é recusado (422)', r.status === 422
    && r.corpo?.renavam?.[0] === 'Já existe um veículo com este RENAVAM cadastrado em sua empresa.', `${r.status} ${texto(r)?.slice(0, 300)}`);
confere('e o chassi repetido também', r.corpo?.chassi?.[0] === 'Já existe um veículo com este chassi cadastrado em sua empresa.', texto(r)?.slice(0, 300));
confere('o banco só impede a repetição dentro da empresa',
    sql(`select count(*) from pg_constraint where conname in ('uk_veiculos_empresa_renavam', 'uk_veiculos_empresa_chassi')`) === '2'
    && sql(`select count(*) from pg_constraint where conname in ('uk_veiculos_renavam', 'uk_veiculos_chassi')`) === '0');

console.log('Rota com CT-es em duas UFs');
const rotaBase = Number(sql(`select id from rotas where empresa_id=${empresaId} and codigo like 'RT-CTE-%' order by id desc limit 1`));
for (const [tabela, sequencia] of [['rotas', 'rotas_id_seq'], ['documentos', 'documentos_id_seq'], ['ctes', 'ctes_id_seq']])
    sql(`select setval('${sequencia}', greatest((select coalesce(max(id), 1) from ${tabela}), (select last_value from ${sequencia})))`);
const rota = Number(sql(`insert into rotas select (jsonb_populate_record(null::rotas, to_jsonb(r) || jsonb_build_object('id', nextval('rotas_id_seq'),
    'codigo', 'RT-P7-${execucao}'))).* from rotas r where r.id=${rotaBase} returning id`));
const cteBase = Number(sql(`select d.id from documentos d join ctes c on c.documento_id=d.id where d.empresa_id=${empresaId} and d.tipo='CTE'
    and d.rota_id=${rotaBase} order by d.id limit 1`) || sql(`select d.id from documentos d join ctes c on c.documento_id=d.id
    where d.empresa_id=${empresaId} and d.tipo='CTE' order by d.id limit 1`));
const ufOrigem = sql(`select uf_fim from ctes where documento_id=${cteBase}`);
const outraUf = ufOrigem === 'PB' ? 'RN' : 'PB';
function clonarCte(numero, uf, municipio) {
    const id = Number(sql(`insert into documentos select (jsonb_populate_record(null::documentos, to_jsonb(d) || jsonb_build_object(
        'id', nextval('documentos_id_seq'), 'numero', ${numero}, 'status', 'AUTORIZADO', 'chave', '${chave(numero)}', 'rota_id', ${rota},
        'ambiente', 2))).* from documentos d where d.id=${cteBase} returning id`));
    sql(`insert into ctes select (jsonb_populate_record(null::ctes, to_jsonb(c) || jsonb_build_object('id', nextval('ctes_id_seq'),
        'documento_id', ${id}, 'uf_fim', '${uf}', 'codigo_municipio_fim', '${municipio[0]}', 'nome_municipio_fim', '${municipio[1]}'))).*
        from ctes c where c.documento_id=${cteBase}`);
    return id;
}
const municipioOrigem = sql(`select codigo_municipio_fim || '|' || nome_municipio_fim from ctes where documento_id=${cteBase}`).split('|');
const cteUf1 = clonarCte(700000 + execucao, ufOrigem, municipioOrigem);
const cteUf2 = clonarCte(800000 + execucao, outraUf, outraUf === 'PB' ? ['2507507', 'João Pessoa'] : ['2408102', 'Natal']);

r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rota}`, { token: admin });
const manifestos = r.corpo?.manifestos ?? [];
confere('a sugestão traz um MDF-e por UF de descarregamento', r.status === 200 && manifestos.length === 2
    && manifestos.every(m => !m.documento && m.mdfe), `${r.status} ${JSON.stringify(manifestos.map(m => m.ufDescarregamento))}`);
const daUf = (uf) => manifestos.find(m => m.ufDescarregamento === uf);
confere('cada MDF-e leva só os CT-es da sua UF', daUf(ufOrigem)?.mdfe?.documentos?.map(d => d.documentoId).join() === String(cteUf1)
    && daUf(outraUf)?.mdfe?.documentos?.map(d => d.documentoId).join() === String(cteUf2), JSON.stringify(manifestos.map(m => m.mdfe?.documentos)));
confere('a UF de descarregamento vem no formulário', daUf(outraUf)?.mdfe?.ufDescarregamento === outraUf);
confere('não pede mais outro MDF-e para os CT-es de outra UF', !r.corpo?.pendencias?.some(p => p.includes('UFs diferentes')), JSON.stringify(r.corpo?.pendencias));
confere('condutor e veículo valem para os dois', manifestos.every(m => m.mdfe?.condutores?.length === daUf(ufOrigem)?.mdfe?.condutores?.length
    && m.mdfe?.veiculos?.length === daUf(ufOrigem)?.mdfe?.veiculos?.length));

console.log('Emissão dos dois MDF-es');
const emitidos = [];
for (const m of manifestos) {
    const corpo = { ...m.mdfe, valorCargaTotal: m.mdfe.valorCargaTotal || 1000, quantidadeCarga: m.mdfe.quantidadeCarga || 100, unidadeMedidaCarga: m.mdfe.unidadeMedidaCarga || '01',
        produtoPredominante: { tipoCarga: '05', ...m.mdfe.produtoPredominante, descricao: m.mdfe.produtoPredominante?.descricao || 'Cosméticos', ncm: m.mdfe.produtoPredominante?.ncm || '33049910' } };
    r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo });
    confere(`MDF-e para ${m.ufDescarregamento} passa a validação e chega ao emissor`, r.status === 400 && r.corpo?.documento, `${r.status} ${texto(r)?.slice(0, 300)}`);
    emitidos.push(r.corpo?.documento);
}
r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rota}`, { token: admin });
confere('a sugestão mostra os dois MDF-es com erro, cada um na sua UF', r.corpo?.manifestos?.length === 2
    && r.corpo.manifestos.every(m => m.documento?.status === 'ERRO' && emitidos.includes(m.documento.id) && m.mdfe), JSON.stringify(r.corpo?.manifestos?.map(m => m.documento)));
r = await chamar('GET', `/emissor/documentos/por-rota?rotaIds=${rota}`, { token: admin });
confere('por rota lista os dois MDF-es', r.corpo?.[0]?.mdfes?.length === 2 && r.corpo[0].mdfes.every(m => m.status === 'ERRO'), JSON.stringify(r.corpo));
confere('MDF-e com erro não conta como manifesto feito', r.corpo?.[0]?.ctesSemMdfe === 2, JSON.stringify(r.corpo));

sql(`update documentos set status='AUTORIZADO', chave='${chave(600000 + execucao, '58')}' where id=${emitidos[0]}`);
r = await chamar('GET', `/emissor/documentos/por-rota?rotaIds=${rota}`, { token: admin });
confere('com um autorizado, só um CT-e fica sem MDF-e', r.corpo?.[0]?.ctesSemMdfe === 1, JSON.stringify(r.corpo));

console.log('CT-e de MDF-e encerrado');
const numeroEncerrado = Number(sql(`select numero from documentos where id=${emitidos[0]}`));
const cteDoEncerrado = Number(sql(`select d.id from mdfe_documentos_vinculados v join mdfes m on m.id=v.mdfe_id join ctes c on c.id=v.cte_id
    join documentos d on d.id=c.documento_id where m.documento_id=${emitidos[0]} limit 1`));
sql(`update documentos set status='ENCERRADO' where id=${emitidos[0]}`);
r = await chamar('GET', `/emissor/mdfe/ctes-disponiveis?termo=${sql(`select numero from documentos where id=${cteDoEncerrado}`)}`, { token: admin });
const disponivel = r.corpo?.find?.(c => c.documentoId === cteDoEncerrado);
confere('o CT-e volta a ficar disponível', !!disponivel, texto(r)?.slice(0, 300));
confere('e avisa em qual MDF-e encerrado ele esteve', disponivel?.mdfeEncerradoNumero === numeroEncerrado, JSON.stringify(disponivel));
r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rota}`, { token: admin });
const ufEncerrada = r.corpo?.manifestos?.find(m => m.documento?.id === emitidos[0])?.ufDescarregamento;
confere('a sugestão propõe um MDF-e novo para a UF do encerrado', r.corpo?.manifestos?.some(m => !m.documento && m.ufDescarregamento === ufEncerrada
    && m.mdfe?.documentos?.some(d => d.documentoId === cteDoEncerrado)), JSON.stringify(r.corpo?.manifestos?.map(m => [m.ufDescarregamento, m.documento?.status])));

console.log('Numeração por ambiente');
const proximo = (ambiente) => sql(`select proximo_numero from numeracao_documentos where empresa_emitente_id=${emitenteId} and modelo=58 and ambiente=${ambiente}`);
sql(`insert into numeracao_documentos (empresa_emitente_id, modelo, serie, ambiente, ultimo_numero, proximo_numero, created_at, updated_at)
     select empresa_emitente_id, modelo, serie, 1, 0, 1, now(), now() from numeracao_documentos
      where empresa_emitente_id=${emitenteId} and modelo=58 and ambiente=2
        and not exists (select 1 from numeracao_documentos n where n.empresa_emitente_id=${emitenteId} and n.modelo=58 and n.ambiente=1)`);
r = await chamar('GET', `/emissor/documentos/numeracao/emitente/${emitenteId}/modelo/58`, { token: admin });
confere('a lista mostra só a numeração do ambiente do emitente (homologação)', r.status === 200 && r.corpo.length >= 1 && r.corpo.every(n => n.ambiente === 2), texto(r)?.slice(0, 300));
const proximoHomologacao = proximo(2);
const proximoProducao = proximo(1);
sql(`update empresas_emitentes set tipo_ambiente=1 where id=${emitenteId}`);
try {
    r = await chamar('GET', `/emissor/documentos/numeracao/emitente/${emitenteId}/modelo/58`, { token: admin });
    confere('em produção a lista mostra a sequência de produção', r.corpo?.length >= 1 && r.corpo.every(n => n.ambiente === 1), texto(r)?.slice(0, 300));
    const formulario = (await chamar('GET', `/emissor/mdfe/${emitidos[1]}/edicao`, { token: admin })).corpo;
    r = await chamar('POST', `/emissor/mdfe/${emitidos[1]}/reenviar`, { token: admin, corpo: formulario });
    confere('o reenvio chega ao emissor', r.status === 400 && r.corpo?.documento === emitidos[1], `${r.status} ${texto(r)?.slice(0, 300)}`);
    confere('o documento passa para produção com o número da sequência de produção',
        sql(`select ambiente || '|' || numero from documentos where id=${emitidos[1]}`) === `1|${proximoProducao}`,
        `${sql(`select ambiente || '|' || numero from documentos where id=${emitidos[1]}`)} esperado 1|${proximoProducao}`);
    confere('a sequência de homologação não andou', proximo(2) === proximoHomologacao, `${proximo(2)} ${proximoHomologacao}`);
    confere('a sequência de produção andou', Number(proximo(1)) === Number(proximoProducao) + 1);
} finally {
    sql(`update empresas_emitentes set tipo_ambiente=2 where id=${emitenteId}`);
}

console.log('Contingência SVC');
const caminho = `/emissor/emitentes/${emitenteId}/contingencia`;
sql(`update empresas_emitentes set contingencia_tipo_emissao=null, contingencia_inicio=null, contingencia_justificativa=null where id=${emitenteId}`);
r = await chamar('POST', caminho, { token: admin, corpo: { justificativa: 'curta' } });
confere('justificativa curta recusada', r.status === 400 && r.corpo === 'A justificativa da contingência deve ter de 15 a 256 caracteres.', `${r.status} ${texto(r)}`);
r = await chamar('POST', caminho, { token: outra, corpo: { justificativa: 'SEFAZ do estado fora do ar' } });
confere('outra empresa não liga a contingência deste emitente', r.status === 400 && r.corpo === 'Empresa emitente não encontrada.', `${r.status} ${texto(r)}`);
r = await chamar('POST', caminho, { token: admin, corpo: { justificativa: '  SEFAZ do estado fora do ar  ' } });
const ufEmitente = sql(`select c.uf from empresas_emitentes e join cidades c on c.id=e.cidade_id where e.id=${emitenteId}`);
const svcEsperada = ['PE', 'SP', 'MS', 'MT'].includes(ufEmitente) ? ['SVC-RS', 7] : ['SVC-SP', 8];
confere('ativa a contingência na SVC da UF do emitente', r.status === 200 && r.corpo?.contingenciaSvc === svcEsperada[0]
    && r.corpo?.contingenciaTipoEmissao === svcEsperada[1] && r.corpo?.contingenciaJustificativa === 'SEFAZ do estado fora do ar' && !!r.corpo?.contingenciaInicio,
    `${r.status} ${texto(r)?.slice(0, 400)}`);
r = await chamar('POST', caminho, { token: admin, corpo: { justificativa: 'SEFAZ do estado fora do ar' } });
confere('não liga duas vezes', r.status === 400 && String(r.corpo).startsWith('A contingência já está ativa desde'), `${r.status} ${texto(r)}`);

const cteComErro = Number(sql(`select id from documentos where empresa_id=${empresaId} and tipo='CTE' and json_formulario is not null and id not in (${cteUf1}, ${cteUf2})
    and not exists (select 1 from documentos_romaneios dr join documentos_romaneios outro on outro.romaneio_id=dr.romaneio_id and outro.documento_id<>dr.documento_id
                     join documentos o on o.id=outro.documento_id where dr.documento_id=documentos.id and o.status in ('AUTORIZADO','PROCESSANDO','PENDENTE'))
    and not exists (select 1 from ctes c join mdfe_documentos_vinculados v on v.cte_id=c.id where c.documento_id=documentos.id)
    order by id desc limit 1`));
if (cteComErro) sql(`update documentos set status='ERRO', chave=null where id=${cteComErro}`);
const ultimoEnvio = () => sql(`select json_envio from documento_eventos where documento_id=${cteComErro} and tipo='AUTORIZACAO' order by id desc limit 1`);
if (cteComErro) {
    const formulario = (await chamar('GET', `/emissor/cte/${cteComErro}/edicao`, { token: admin })).corpo;
    r = await chamar('POST', `/emissor/cte/${cteComErro}/reenviar`, { token: admin, corpo: { ...formulario, romaneioId: null } });
    confere('o reenvio em contingência chega ao emissor', r.status === 400 && r.corpo?.documento === cteComErro, `${r.status} ${texto(r)?.slice(0, 300)}`);
    confere('o CT-e sai com o tipo de emissão da SVC', sql(`select tipo_emissao from documentos where id=${cteComErro}`) === String(svcEsperada[1]));
    const envio = ultimoEnvio();
    confere('o XML leva tpEmis, início e justificativa da contingência', new RegExp(`"tpEmis"\\s*:\\s*"${svcEsperada[1]}"`, 'i').test(envio)
        && /"dhCont"\s*:\s*"\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}-03:00"/i.test(envio) && /"xJust"\s*:\s*"SEFAZ do estado fora do ar"/i.test(envio), envio?.slice(0, 400));
} else {
    confere('há CT-e com erro para reenviar em contingência', false);
}

r = await chamar('DELETE', caminho, { token: admin });
confere('volta ao normal', r.status === 200 && r.corpo?.emitente?.contingenciaInicio === null && r.corpo?.emitente?.contingenciaSvc === null, `${r.status} ${texto(r)?.slice(0, 300)}`);
if (cteComErro) {
    const formulario = (await chamar('GET', `/emissor/cte/${cteComErro}/edicao`, { token: admin })).corpo;
    r = await chamar('POST', `/emissor/cte/${cteComErro}/reenviar`, { token: admin, corpo: { ...formulario, romaneioId: null } });
    confere('depois o reenvio sai em emissão normal, sem dados de contingência', sql(`select tipo_emissao from documentos where id=${cteComErro}`) === '1'
        && !/"dhCont"\s*:\s*"/i.test(ultimoEnvio()), ultimoEnvio()?.slice(0, 300));
}

console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
