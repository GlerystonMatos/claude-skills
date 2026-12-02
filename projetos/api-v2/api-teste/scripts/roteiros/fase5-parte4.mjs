import { execFileSync } from 'node:child_process';
import { createServer } from 'node:http';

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
function chaveNfe(numero, modelo = '55') {
    const base = '23' + '2612' + '11222333000181' + modelo + '001' + String(numero).padStart(9, '0') + '1' + String(numero).padStart(8, '0');
    let soma = 0, peso = 2;
    for (let i = base.length - 1; i >= 0; i--) { soma += Number(base[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
    const resto = soma % 11;
    return base + (resto < 2 ? 0 : 11 - resto);
}

const recebidos = [];
let resposta = () => ({ status: 200, corpo: { cStat: 135, xMotivo: 'Evento registrado e vinculado a MDF-e', nProt: '358260000012345', chDFe: '', xml: '<x/>' } });
const emissor = createServer((req, res) => {
    let corpo = '';
    req.on('data', d => corpo += d);
    req.on('end', () => {
        const caminho = req.url.split('?')[0];
        if (caminho.endsWith('/Login/Autenticar')) {
            res.writeHead(200, { 'Content-Type': 'application/json' });
            return res.end(JSON.stringify({ token: 'falso' }));
        }
        recebidos.push({ caminho, corpo: JSON.parse(corpo || '{}') });
        const r = resposta(caminho);
        res.writeHead(r.status, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify(r.corpo));
    });
});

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

console.log('Inclusão de DF-e: preparação');
const mdfeId = Number(sql(`select d.id from documentos d join mdfes m on m.documento_id=d.id where d.empresa_id=${empresaId} and d.tipo='MDFE' and d.rota_id is not null order by d.id desc limit 1`));
const rotaId = sql(`select rota_id from documentos where id=${mdfeId}`);
const chaveMdfe = '23261211222333000181580010000000021000000025';
sql(`update documentos set status='AUTORIZADO', chave='${chaveMdfe}' where id=${mdfeId}`);
sql(`delete from documento_eventos where documento_id=${mdfeId} and tipo in ('INCLUSAO_DFE', 'AUTORIZACAO') and protocolo is not null`);
sql(`insert into documento_eventos (documento_id, tipo, protocolo, data, created_at, updated_at) values (${mdfeId}, 'AUTORIZACAO', '323260000000777', now(), now(), now())`);
sql(`update mdfes set uf_carregamento='CE', codigo_municipio_carregamento='2304400', nome_municipio_carregamento='Fortaleza' where documento_id=${mdfeId}`);
const romaneioRota = sql(`select id from romaneios where rota_id=${rotaId} order by id limit 1`);
const [nfe1, nfe2, nfe3] = [chaveNfe(9001), chaveNfe(9002), chaveNfe(9003)];
sql(`delete from barras where romaneio_id=${romaneioRota} and codigo like '232612%'`);
sql(`insert into barras (id, codigo, romaneio_id, created_at, updated_at) values
     (gen_random_uuid()::text, '${nfe1}', ${romaneioRota}, now(), now()), (gen_random_uuid()::text, '${nfe2}', ${romaneioRota}, now(), now()),
     (gen_random_uuid()::text, '12345', ${romaneioRota}, now(), now())`);
const chaveDoCte = sql(`select r.chave_nfe from mdfe_documentos_vinculados v join mdfes m on m.id=v.mdfe_id join cte_documentos_referenciados r on r.cte_id=v.cte_id
     where m.documento_id=${mdfeId} and r.chave_nfe is not null limit 1`);

console.log('Inclusão de DF-e: sugestão');
r = await chamar('GET', `/emissor/mdfe/${mdfeId}/incluir-dfe/sugestao`, { token: admin });
const sugestao = r.corpo;
confere('traz o carregamento do MDF-e com a UF', r.status === 200 && sugestao?.codigoMunicipioCarregamento === '2304400' && sugestao?.municipioCarregamento === 'Fortaleza'
    && sugestao?.ufCarregamento === 'CE',
    `${r.status} ${JSON.stringify(sugestao)?.slice(0, 300)}`);
confere('sugere as NF-es válidas das barras dos romaneios da rota', [nfe1, nfe2].every(c => sugestao?.sugeridas?.some(s => s.chaveNFe === c && s.romaneioId === Number(romaneioRota)))
    && !sugestao?.sugeridas?.some(s => s.chaveNFe === '12345'), JSON.stringify(sugestao?.sugeridas)?.slice(0, 300));
if (chaveDoCte)
    confere('NF-e que já está num CT-e do MDF-e não é sugerida e aparece como incluída', sugestao?.incluidas?.includes(chaveDoCte)
        && !sugestao?.sugeridas?.some(s => s.chaveNFe === chaveDoCte), JSON.stringify(sugestao?.incluidas));
r = await chamar('GET', `/emissor/mdfe/${mdfeId}/incluir-dfe/sugestao`, { token: outra });
confere('outra empresa não acha o MDF-e', r.status === 400, `${r.status}`);
r = await chamar('GET', `/emissor/mdfe/${mdfeId}/incluir-dfe/sugestao`, { token: app });
confere('usuário sem permissão de eventos recebe 403', r.status === 403, `${r.status}`);

console.log('Inclusão de DF-e: validações');
const inclusao = (documentos, extra = {}) => ({ documentos, ...extra });
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([]) });
confere('sem NF-e dá erro no campo documentos', r.status === 422 && JSON.stringify(r.corpo).includes('Informe ao menos uma NF-e'), `${r.status} ${JSON.stringify(r.corpo)}`);
const erradoDv = nfe1.slice(0, 43) + ((Number(nfe1[43]) + 1) % 10);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([
    { chaveNFe: erradoDv, codigoMunicipioDescarga: '2611606' },
    { chaveNFe: chaveNfe(9004, '57'), codigoMunicipioDescarga: '2611606' },
    { chaveNFe: nfe2, codigoMunicipioDescarga: '9999999' },
    { chaveNFe: nfe3, codigoMunicipioDescarga: '2611606' },
    { chaveNFe: nfe3, codigoMunicipioDescarga: '2611606' }]) });
const e = JSON.stringify(r.corpo);
confere('dígito errado, modelo 57, município inexistente e chave repetida apontam cada linha', r.status === 422
    && e.includes('documentos[0].chaveNFe') && e.includes('documentos[1].chaveNFe') && e.includes('documentos[2].codigoMunicipioDescarga')
    && e.includes('documentos[4].chaveNFe') && !e.includes('documentos[3]'), `${r.status} ${e}`);
if (chaveDoCte) {
    r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: chaveDoCte, codigoMunicipioDescarga: '2611606' }]) });
    confere('NF-e que já está no MDF-e é recusada', r.status === 422 && JSON.stringify(r.corpo).includes('já está no MDF-e'), `${r.status} ${JSON.stringify(r.corpo)}`);
}
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: nfe1, codigoMunicipioDescarga: '2611606' }], { codigoMunicipioCarregamento: '1' }) });
confere('município de carregamento inválido dá erro no campo', r.status === 422 && JSON.stringify(r.corpo).includes('codigoMunicipioCarregamento'), `${r.status}`);
r = await chamar('POST', `/emissor/mdfe/${cteAutorizado}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: nfe1, codigoMunicipioDescarga: '2611606' }]) });
confere('CT-e não aceita inclusão de DF-e', r.status === 400 && String(r.corpo).includes('MDF-e autorizado'), `${r.status}`);

console.log('Inclusão de DF-e: emissor');
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: nfe1, codigoMunicipioDescarga: '2611606' }]) });
confere('emissor fora do ar devolve a rejeição estruturada', r.status === 400 && r.corpo?.documento === mdfeId, `${r.status} ${JSON.stringify(r.corpo)}`);

await new Promise(resolve => emissor.listen(3998, '127.0.0.1', resolve));
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([
    { chaveNFe: ` ${nfe1.slice(0, 20)} ${nfe1.slice(20)} `, codigoMunicipioDescarga: '2611606' }, { chaveNFe: nfe2, codigoMunicipioDescarga: '2611606' }]) });
const enviado = recebidos.at(-1);
confere('inclusão aceita devolve o MDF-e com o evento', r.status === 200 && r.corpo?.status === 'AUTORIZADO'
    && r.corpo?.eventos?.some(ev => ev.tipo === 'INCLUSAO_DFE' && ev.protocolo === '358260000012345'), `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 300)}`);
confere('envia chave, protocolo da autorização, sequência 1, carregamento e NF-es com o nome do município', enviado?.caminho === '/Mdfe/InclusaoDFe'
    && enviado.corpo.chave === chaveMdfe && enviado.corpo.protocolo === '323260000000777' && enviado.corpo.sequencialEvento === 1
    && enviado.corpo.codigoMunicipioCarregamento === '2304400' && enviado.corpo.municipioCarregamento?.toUpperCase() === 'FORTALEZA'
    && enviado.corpo.documentos?.length === 2 && enviado.corpo.documentos[0].chaveNFe === nfe1
    && enviado.corpo.documentos[0].codigoMunicipioDescarga === '2611606' && enviado.corpo.documentos[0].municipioDescarga?.toUpperCase() === 'RECIFE', JSON.stringify(enviado?.corpo)?.slice(0, 400));
r = await chamar('GET', `/emissor/mdfe/${mdfeId}/incluir-dfe/sugestao`, { token: admin });
confere('as NF-es incluídas saem da sugestão e entram nas incluídas', r.corpo?.incluidas?.includes(nfe1) && !r.corpo?.sugeridas?.some(s => s.chaveNFe === nfe1),
    JSON.stringify(r.corpo)?.slice(0, 300));
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: nfe1, codigoMunicipioDescarga: '2611606' }]) });
confere('NF-e já incluída por evento é recusada', r.status === 422 && JSON.stringify(r.corpo).includes('já está no MDF-e'), `${r.status}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: nfe3, codigoMunicipioDescarga: '2611606' }]) });
confere('a segunda inclusão usa a sequência 2', r.status === 200 && recebidos.at(-1).corpo.sequencialEvento === 2, JSON.stringify(recebidos.at(-1)?.corpo)?.slice(0, 200));

resposta = () => ({ status: 200, corpo: { cStat: 668, xMotivo: 'Rejeicao: NF-e nao pode ser incluida' } });
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: chaveNfe(9005), codigoMunicipioDescarga: '2611606' }]) });
confere('rejeição volta com cStat e o MDF-e continua autorizado', r.status === 400 && r.corpo?.cStat === 668
    && sql(`select status from documentos where id=${mdfeId}`) === 'AUTORIZADO', `${r.status} ${JSON.stringify(r.corpo)}`);
resposta = () => ({ status: 400, corpo: { message: "Campo 'Protocolo' deve conter 15 numeros." } });
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: chaveNfe(9006), codigoMunicipioDescarga: '2611606' }]) });
confere('erro do emissor mostra a mensagem dele', r.status === 400 && (r.corpo?.rejeicao ?? r.corpo?.mensagemCompleta) === "Campo 'Protocolo' deve conter 15 numeros.", `${r.status} ${JSON.stringify(r.corpo)}`);

sql(`update empresas set documentos_habilitado = false where id=${empresaId}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: chaveNfe(9007), codigoMunicipioDescarga: '2611606' }]) });
confere('empresa sem documentos habilitados não inclui NF-e', r.status === 400 && String(r.corpo).includes('não está habilitada'), `${r.status}`);
sql(`update empresas set documentos_habilitado = true where id=${empresaId}`);
sql(`update documentos set status='ENCERRADO' where id=${mdfeId}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-dfe`, { token: admin, corpo: inclusao([{ chaveNFe: chaveNfe(9008), codigoMunicipioDescarga: '2611606' }]) });
confere('MDF-e encerrado não aceita inclusão', r.status === 400 && String(r.corpo).includes('não encerrado'), `${r.status}`);
sql(`update documentos set status='AUTORIZADO' where id=${mdfeId}`);

r = await chamar('GET', `/emissor/documentos/${mdfeId}`, { token: admin });
confere('o detalhe lista a inclusão com as chaves', r.status === 200 && JSON.stringify(r.corpo).includes('INCLUSAO_DFE') && JSON.stringify(r.corpo).includes(nfe1), `${r.status}`);

emissor.close();
console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
