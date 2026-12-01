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

const recebidos = [];
let resposta = () => ({ status: 200, corpo: { cStat: 135, xMotivo: 'Evento registrado e vinculado a CT-e', nProt: '123456789012345' } });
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
sql(`update empresas_emitentes set empresa_emissor_id = coalesce(empresa_emissor_id, 'efad9868-250d-4d05-aef5-a239291c0c5a') where empresa_id=${empresaId}`);

const cteId = Number(sql(`select d.id from documentos d join ctes c on c.documento_id=d.id where d.empresa_id=${empresaId} and d.tipo='CTE' order by d.id limit 1`));
const chaveCte = '23261211222333000181570010000001231000001237';
sql(`update documentos set status='AUTORIZADO', chave='${chaveCte}' where id=${cteId}`);
sql(`delete from documento_eventos where documento_id=${cteId} and tipo in ('CARTA_CORRECAO','INCLUSAO_CONDUTOR')`);
const cteErroId = Number(sql(`select id from documentos where empresa_id=${empresaId} and tipo='CTE' and id<>${cteId} order by id limit 1`));
sql(`update documentos set status='ERRO' where id=${cteErroId}`);

const mdfeId = Number(sql(`select d.id from documentos d join mdfes m on m.documento_id=d.id where d.empresa_id=${empresaId} and d.tipo='MDFE' order by d.id desc limit 1`));
const chaveMdfe = '23261211222333000181580010000000071000000075';
sql(`update documentos set status='AUTORIZADO', chave='${chaveMdfe}' where id=${mdfeId}`);
sql(`delete from documento_eventos where documento_id=${mdfeId} and tipo='INCLUSAO_CONDUTOR'`);

const cpfNovo = '11144477735';
sql(`delete from motoristas where empresa_id=${empresaId} and cpf in ('${cpfNovo}', '39053344705')`);
let r = await chamar('POST', '/emissor/motoristas', { token: admin, corpo: { nome: ' Maria Condutora ', cpf: '111.444.777-35', ativo: true } });
const motoristaNovo = r.corpo?.id ?? Number(sql(`select id from motoristas where empresa_id=${empresaId} and cpf='${cpfNovo}'`));
const condutorAtual = Number(sql(`select c.motorista_id from mdfe_condutores c join mdfes m on m.id=c.mdfe_id where m.documento_id=${mdfeId} and c.motorista_id is not null limit 1`) || 0);
const inativo = Number(sql(`insert into motoristas (empresa_id, nome, cpf, ativo, created_at, updated_at) values (${empresaId}, 'Inativo', '39053344705', false, now(), now()) returning id`));
const outraEmpresaId = sql(`select id from empresas where login='outraemp'`);
const motoristaOutra = Number(sql(`insert into motoristas (empresa_id, nome, cpf, ativo, created_at, updated_at) values (${outraEmpresaId}, 'Outro', '52998224725', true, now(), now()) returning id`));

const correcao = { correcoes: [{ grupo: ' compl ', campo: 'xObs', valor: ' Entregar no portão 2 ' }] };

console.log('Carta de correção: validações');
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: app, corpo: correcao });
confere('usuário sem a permissão de eventos recebe 403', r.status === 403, `${r.status}`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: outra, corpo: correcao });
confere('outra empresa não acha o CT-e', r.status === 400 && String(r.corpo).includes('não encontrado'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/cte/${cteErroId}/carta-correcao`, { token: admin, corpo: correcao });
confere('CT-e não autorizado é recusado', r.status === 400 && String(r.corpo).includes('CT-e autorizado'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/cte/${mdfeId}/carta-correcao`, { token: admin, corpo: correcao });
confere('MDF-e não aceita carta de correção', r.status === 400, `${r.status}`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: { correcoes: [] } });
confere('sem correção dá erro no campo correcoes', r.status === 422 && JSON.stringify(r.corpo).includes('Informe ao menos uma correção'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: { correcoes: [{ grupo: 'dados do remetente', campo: '', valor: '', numeroItem: 0 }] } });
const erros = JSON.stringify(r.corpo);
confere('grupo, campo, valor e item inválidos apontam cada campo', r.status === 422 && ['correcoes[0].grupo', 'correcoes[0].campo', 'correcoes[0].valor', 'correcoes[0].numeroItem'].every(k => erros.includes(k)), `${r.status} ${erros}`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: { correcoes: [{ grupo: 'vPrest', campo: 'vTPrest', valor: '10.00' }] } });
confere('valor da prestação não pode ser corrigido', r.status === 422 && JSON.stringify(r.corpo).includes('não pode alterar valores'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: { correcoes: [{ grupo: 'rem', campo: 'CNPJ', valor: '11444777000161' }] } });
confere('CNPJ de parte não pode ser corrigido', r.status === 422, `${r.status}`);

console.log('Carta de correção: emissor');
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: correcao });
confere('emissor fora do ar devolve a rejeição estruturada', r.status === 400 && r.corpo?.documento === cteId && /não respondeu/.test(r.corpo?.rejeicao ?? r.corpo?.mensagemCompleta ?? ''), `${r.status} ${JSON.stringify(r.corpo)}`);
confere('a tentativa fica registrada e o CT-e continua autorizado',
    sql(`select d.status || '|' || count(e.id) from documentos d join documento_eventos e on e.documento_id=d.id and e.tipo='CARTA_CORRECAO' where d.id=${cteId} group by d.status`) === 'AUTORIZADO|1');

await new Promise(ok => emissor.listen(3998, '127.0.0.1', ok));
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: correcao });
const enviado = recebidos.at(-1);
confere('carta aceita devolve o CT-e autorizado com o evento', r.status === 200 && r.corpo?.status === 'AUTORIZADO'
    && r.corpo?.eventos?.some(e => e.tipo === 'CARTA_CORRECAO' && e.protocolo === '123456789012345'), `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 300)}`);
confere('envia ao emissor chave, condição de uso, sequência 1 e correção sem espaços', enviado?.caminho === '/Cte/EnviarCartaCorrecao'
    && enviado.corpo.chave === chaveCte && enviado.corpo.sequencialEvento === 1 && enviado.corpo.condicaoUso?.startsWith('A Carta de Correcao')
    && enviado.corpo.infCorrecoes?.[0]?.grupoAlterado === 'compl' && enviado.corpo.infCorrecoes[0].valorAlterado === 'Entregar no portão 2'
    && !('numeroItemAlterado' in enviado.corpo.infCorrecoes[0]) && /T\d{2}:\d{2}:\d{2}-03:00$/.test(enviado.corpo.dataEvento), JSON.stringify(enviado));
confere('o motivo do evento resume a correção', sql(`select motivo from documento_eventos where documento_id=${cteId} and tipo='CARTA_CORRECAO' and protocolo is not null`) === 'compl.xObs = Entregar no portão 2');

r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: { correcoes: [{ grupo: 'infQ', campo: 'qCarga', valor: '12', numeroItem: 2 }] } });
confere('a segunda carta usa a sequência 2 e manda o item', r.status === 200 && recebidos.at(-1).corpo.sequencialEvento === 2
    && recebidos.at(-1).corpo.infCorrecoes[0].numeroItemAlterado === 2, JSON.stringify(recebidos.at(-1)?.corpo));

resposta = () => ({ status: 200, corpo: { cStat: 573, xMotivo: 'Rejeicao: Duplicidade de evento' } });
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: correcao });
confere('rejeição da SEFAZ volta com cStat e motivo', r.status === 400 && r.corpo?.cStat === 573 && r.corpo?.rejeicao === 'Rejeicao: Duplicidade de evento', `${r.status} ${JSON.stringify(r.corpo)}`);
confere('rejeição não muda o status nem conta na sequência', sql(`select status from documentos where id=${cteId}`) === 'AUTORIZADO'
    && sql(`select count(*) from documento_eventos where documento_id=${cteId} and tipo='CARTA_CORRECAO' and protocolo is not null`) === '2'
    && sql(`select codigo_retorno from documento_eventos where documento_id=${cteId} and tipo='CARTA_CORRECAO' order by id desc limit 1`) === '573');

resposta = () => ({ status: 400, corpo: { message: 'Certificado digital vencido.' } });
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: correcao });
confere('erro do emissor mostra a mensagem dele', r.status === 400 && (r.corpo?.rejeicao ?? r.corpo?.mensagemCompleta) === 'Certificado digital vencido.', `${r.status} ${JSON.stringify(r.corpo)}`);

resposta = () => ({ status: 200, corpo: { cStat: 135, xMotivo: 'Evento registrado', nProt: '1' } });
sql(`insert into documento_eventos (documento_id, tipo, protocolo, data, created_at, updated_at)
     select ${cteId}, 'CARTA_CORRECAO', 'p' || g, now(), now(), now() from generate_series(1, 18) g`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: correcao });
confere('com 20 cartas aceitas a 21ª é recusada', r.status === 422 && JSON.stringify(r.corpo).includes('limite da SEFAZ'), `${r.status} ${JSON.stringify(r.corpo)}`);
sql(`delete from documento_eventos where documento_id=${cteId} and protocolo like 'p%'`);

sql(`update empresas set documentos_habilitado = false where id=${empresaId}`);
r = await chamar('POST', `/emissor/cte/${cteId}/carta-correcao`, { token: admin, corpo: correcao });
confere('empresa sem documentos habilitados não envia eventos', r.status === 400 && String(r.corpo).includes('não está habilitada'), `${r.status} ${JSON.stringify(r.corpo)}`);
sql(`update empresas set documentos_habilitado = true where login in ('testedocs', 'outraemp')`);

console.log('Inclusão de condutor');
resposta = () => ({ status: 200, corpo: { evento: { cStat: 135, xMotivo: 'Evento registrado e vinculado a MDF-e', msg: 'Evento registrado e vinculado a MDF-e',
    dhRecbto: '2026-12-01T10:00:00', evento: { cStat: 135, nProt: '998877', dhRegEvento: '', chMDFe: chaveMdfe } } } });
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: app, corpo: { motoristaId: motoristaNovo } });
confere('usuário sem a permissão de eventos recebe 403', r.status === 403, `${r.status}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: {} });
confere('sem motorista dá erro no campo', r.status === 422 && JSON.stringify(r.corpo).includes('motoristaId'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: motoristaOutra } });
confere('motorista de outra empresa não é aceito', r.status === 422 && JSON.stringify(r.corpo).includes('não encontrado'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: inativo } });
confere('motorista inativo não é aceito', r.status === 422, `${r.status}`);
if (condutorAtual) {
    r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: condutorAtual } });
    confere('quem já é condutor do MDF-e não é incluído de novo', r.status === 422 && JSON.stringify(r.corpo).includes('já é condutor'), `${r.status} ${JSON.stringify(r.corpo)}`);
}
r = await chamar('POST', `/emissor/mdfe/${cteId}/incluir-condutor`, { token: admin, corpo: { motoristaId: motoristaNovo } });
confere('CT-e não aceita inclusão de condutor', r.status === 400 && String(r.corpo).includes('MDF-e autorizado'), `${r.status}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: outra, corpo: { motoristaId: motoristaNovo } });
confere('outra empresa não acha o MDF-e', r.status === 400, `${r.status}`);

r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: motoristaNovo } });
const inclusao = recebidos.at(-1);
confere('inclusão aceita devolve o MDF-e com o evento', r.status === 200 && r.corpo?.eventos?.some(e => e.tipo === 'INCLUSAO_CONDUTOR' && e.protocolo === '998877'),
    `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 300)}`);
confere('envia ao emissor chave, CPF, nome sem espaços e o emitente', inclusao?.caminho === '/Mdfe/InclusaoCondutor' && inclusao.corpo.chave === chaveMdfe
    && inclusao.corpo.cpf === cpfNovo && inclusao.corpo.xNome === 'Maria Condutora' && inclusao.corpo.emit?.cnpj === '11222333000181' && inclusao.corpo.sequencialEvento === 1, JSON.stringify(inclusao?.corpo)?.slice(0, 300));
confere('a data do registro da SEFAZ fica no evento', sql(`select to_char(data, 'YYYY-MM-DD HH24:MI') from documento_eventos where documento_id=${mdfeId} and tipo='INCLUSAO_CONDUTOR' and protocolo='998877'`) === '2026-12-01 13:00');
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: motoristaNovo } });
confere('o mesmo condutor não é incluído duas vezes', r.status === 422 && JSON.stringify(r.corpo).includes('já é condutor'), `${r.status} ${JSON.stringify(r.corpo)}`);

const outroMotorista = Number(sql(`insert into motoristas (empresa_id, nome, cpf, ativo, created_at, updated_at) values (${empresaId}, 'CPF ruim', '12345678900', true, now(), now()) returning id`));
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: outroMotorista } });
confere('CPF inválido no cadastro pede correção do motorista', r.status === 422 && JSON.stringify(r.corpo).includes('CPF do motorista'), `${r.status} ${JSON.stringify(r.corpo)}`);
sql(`update motoristas set cpf='39053344705', ativo=true where id=${outroMotorista}; update motoristas set cpf='86288366757' where id=${inativo}`);
resposta = () => ({ status: 200, corpo: { evento: { cStat: 579, xMotivo: 'Rejeicao: MDF-e encerrado', evento: { cStat: 579, nProt: null } } } });
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: outroMotorista } });
confere('rejeição da inclusão volta com cStat e a próxima inclusão seria a sequência 2', r.status === 400 && r.corpo?.cStat === 579 && recebidos.at(-1).corpo.sequencialEvento === 2, `${r.status} ${JSON.stringify(r.corpo)}`);
confere('o MDF-e continua autorizado', sql(`select status from documentos where id=${mdfeId}`) === 'AUTORIZADO');

sql(`update documentos set status='ENCERRADO' where id=${mdfeId}`);
resposta = () => ({ status: 200, corpo: { evento: { cStat: 135, evento: { nProt: '1' } } } });
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/incluir-condutor`, { token: admin, corpo: { motoristaId: outroMotorista } });
confere('MDF-e encerrado não aceita inclusão', r.status === 400 && String(r.corpo).includes('não encerrado'), `${r.status} ${JSON.stringify(r.corpo)}`);

r = await chamar('GET', `/emissor/documentos/${mdfeId}`, { token: admin });
confere('o detalhe lista as inclusões com o tipo e o motivo', r.status === 200 && JSON.stringify(r.corpo).includes('INCLUSAO_CONDUTOR')
    && JSON.stringify(r.corpo).includes('Condutor incluído: Maria Condutora (CPF 11144477735)'), `${r.status} ${JSON.stringify(r.corpo)?.slice(0, 300)}`);

emissor.close();
sql(`update documentos set status='AUTORIZADO' where id=${mdfeId}`);
console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
