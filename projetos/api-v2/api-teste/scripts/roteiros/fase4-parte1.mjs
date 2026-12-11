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
const outra = await login('outraemp', 'outraemp', 'outraemp@123');
const empresaId = sql(`select id from empresas where login='testedocs'`);
const rotaId = Number(sql(`select id from rotas where empresa_id=${empresaId} and codigo like 'RT-CTE-%' order by id desc limit 1`));
const usuarioRota = sql(`select usuario_id from rotas where id=${rotaId}`);
const cteId = Number(sql(`select d.id from documentos d where d.tipo='CTE' and d.rota_id=${rotaId} order by id limit 1`));
const cteNumero = Number(sql(`select numero from documentos where id=${cteId}`));
sql(`update usuarios set cpf=null where id=${usuarioRota}`);
sql(`delete from ciots where rota_id=${rotaId}`);
const emitenteId = sql(`select id from empresas_emitentes where empresa_id=${empresaId}`);
sql(`update empresas_emitentes set modal_padrao='01' where id=${emitenteId} and coalesce(modal_padrao, '') = ''`);
sql(`insert into numeracao_documentos (empresa_emitente_id, modelo, serie, ambiente, ultimo_numero, proximo_numero, created_at, updated_at)
     select ${emitenteId}, 58, coalesce(serie_mdfe, 1), 2, u.maior, u.maior + 1, now(), now() from empresas_emitentes e,
       (select coalesce(max(numero), 0) as maior from documentos where empresa_emitente_id=${emitenteId} and modelo=58) u where e.id=${emitenteId}
       and not exists (select 1 from numeracao_documentos n where n.empresa_emitente_id=${emitenteId} and n.modelo=58 and n.serie=coalesce(e.serie_mdfe, 1) and n.ambiente=2)`);

console.log('Sugestão com o CT-e ainda com erro');
let r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rotaId}`, { token: admin });
confere('sugestão responde para a rota', r.status === 200 && r.corpo?.rotaId === rotaId, `${r.status} ${JSON.stringify(r.corpo).slice(0, 300)}`);
confere('o CT-e com erro aparece na lista da rota e fica fora do MDF-e', r.corpo?.ctes?.some(c => c.documentoId === cteId && c.status === 'ERRO') && r.corpo?.manifestos?.[0]?.mdfe?.documentos?.length === 0, JSON.stringify(r.corpo?.ctes));
confere('pendências: nenhum CT-e autorizado, CT-e não autorizado e romaneio sem CT-e', r.corpo?.pendencias?.some(p => p.startsWith('Nenhum CT-e autorizado'))
    && r.corpo?.pendencias?.some(p => p.includes('ainda não foi autorizado')) && r.corpo?.romaneiosSemCte === 1, JSON.stringify(r.corpo?.pendencias));
confere('sem CPF do motorista da rota, o condutor fica pendente', r.corpo?.manifestos?.[0]?.mdfe?.condutores?.length === 0 && r.corpo?.pendencias?.some(p => p.startsWith('Escolha o condutor')), JSON.stringify(r.corpo?.pendencias));
confere('veículo de tração sem rodado aparece nas pendências', r.corpo?.pendencias?.some(p => p.includes('rodado')), JSON.stringify(r.corpo?.pendencias));
confere('sem seguradora ativa, o seguro fica pendente', r.corpo?.pendencias?.some(p => p.startsWith('Nenhuma seguradora ativa')), JSON.stringify(r.corpo?.pendencias));
r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rotaId}`, { token: outra });
confere('rota de outra empresa recusada', r.status === 400, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('CT-e autorizado, motorista, seguradora e CIOT');
const chaveCte = '23261211222333000181570010000001001000001000';
sql(`update documentos set status='AUTORIZADO', chave='${chaveCte}' where id=${cteId}`);
sql(`update usuarios set cpf='52998224725' where id=${usuarioRota}`);
sql(`update veiculos_complemento set tipo_rodado='03', tipo_carroceria=coalesce(tipo_carroceria, '02') where veiculo_id=(select id from veiculos where placa='TST1A25' and empresa_id=${empresaId})`);
const motoristaId = Number(sql(`select id from motoristas where empresa_id=${empresaId} and cpf='52998224725'`));
const seg = await chamar('POST', '/emissor/seguradoras', { token: admin, corpo: { nome: 'Seguradora Teste', cnpj: '11444777000161', apolice: 'AP-1', responsavel: 'EMITENTE', ativo: true } });
const seguradoraId = seg.corpo?.id ?? Number(sql(`select id from seguradoras where empresa_id=${empresaId} order by id desc limit 1`));
sql(`insert into ciots (rota_id, empresa_id, status, numero, codigo_verificador, tentativas, created_at, updated_at)
     values (${rotaId}, ${empresaId}, 'EMITIDO', '1234567890', '12', 0, now(), now())`);
r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rotaId}`, { token: admin });
const m = r.corpo?.manifestos?.[0]?.mdfe;
confere('o CT-e autorizado entra no MDF-e', m?.documentos?.length === 1 && m.documentos[0].documentoId === cteId, JSON.stringify(m?.documentos));
confere('carregamento em Fortaleza/CE e descarregamento em PE (do CT-e)', m?.codigoMunicipioCarregamento === '2304400' && m?.ufCarregamento === 'CE' && m?.ufDescarregamento === 'PE', JSON.stringify(m));
confere('valor da carga e peso em KG somados dos CT-es', Number(m?.valorCargaTotal) === 5000 && Number(m?.quantidadeCarga) === 120.5 && m?.unidadeMedidaCarga === '01', `${m?.valorCargaTotal} ${m?.quantidadeCarga}`);
confere('produto predominante vindo do CT-e e carga geral', m?.produtoPredominante?.descricao === 'Cosméticos' && m?.produtoPredominante?.tipoCarga === '05', JSON.stringify(m?.produtoPredominante));
confere('condutor encontrado pelo CPF do motorista da rota', m?.condutores?.[0]?.motoristaId === motoristaId, JSON.stringify(m?.condutores));
confere('veículo da rota (tração completa) sem pendência', m?.veiculos?.length === 1 && !r.corpo?.pendencias?.some(p => p.includes('veículo')), JSON.stringify(r.corpo?.pendencias));
confere('única seguradora ativa sugerida com o emitente responsável', m?.seguros?.[0]?.seguradoraId === seguradoraId && m?.seguros?.[0]?.responsavelSeguro === 1 && !!m?.seguros?.[0]?.responsavelCnpjCpf, JSON.stringify(m?.seguros));
confere('CIOT emitido da rota com o CPF do motorista', m?.ciot?.ciot === '123456789012' && m?.ciot?.cnpjCpf === '52998224725', JSON.stringify(m?.ciot));
confere('percurso CE → PE apontado para conferência no MDF-e da UF', r.corpo?.manifestos?.[0]?.pendencias?.some(p => p.startsWith('Confira o percurso')), JSON.stringify(r.corpo?.manifestos?.[0]?.pendencias));
const sugerido = { ...m, produtoPredominante: { ...m?.produtoPredominante, ncm: '33049910' } };

console.log('CT-es disponíveis');
r = await chamar('GET', '/emissor/mdfe/ctes-disponiveis', { token: admin });
confere('o CT-e autorizado está disponível', r.status === 200 && r.corpo?.some(c => c.documentoId === cteId && c.rotaId === rotaId), `${r.status} ${JSON.stringify(r.corpo).slice(0, 200)}`);
r = await chamar('GET', `/emissor/mdfe/ctes-disponiveis?termo=${cteNumero}`, { token: admin });
confere('busca pelo número', r.corpo?.some(c => c.documentoId === cteId));
r = await chamar('GET', `/emissor/mdfe/ctes-disponiveis?termo=${chaveCte.slice(10, 30)}`, { token: admin });
confere('busca por parte da chave', r.corpo?.some(c => c.documentoId === cteId));
r = await chamar('GET', `/emissor/mdfe/ctes-disponiveis?excetoRotaId=${rotaId}`, { token: admin });
confere('excetoRotaId tira os CT-es da própria rota', !r.corpo?.some(c => c.documentoId === cteId));
r = await chamar('GET', '/emissor/mdfe/ctes-disponiveis', { token: outra });
confere('outra empresa não vê o CT-e', r.status === 200 && !r.corpo?.some(c => c.documentoId === cteId), `${r.status}`);

console.log('Validação do formulário');
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: {} });
const campos = ['ufCarregamento', 'municipioCarregamento', 'ufDescarregamento', 'documentos', 'veiculos', 'condutores', 'valorCargaTotal', 'quantidadeCarga', 'produtoPredominante.descricao'];
confere('formulário vazio: 422 com os campos obrigatórios', r.status === 422 && campos.every(c => r.corpo?.[c]), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, ufDescarregamento: 'SP' } });
confere('CT-e de outra UF de destino apontado', r.status === 422 && String(r.corpo?.documentos).includes('termina em PE'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, percurso: ['CE', 'PB'] } });
confere('percurso com a UF de carregamento recusado', r.status === 422 && r.corpo?.percurso, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, percurso: ['PB', 'XX'] } });
confere('UF inválida no percurso', r.status === 422 && String(r.corpo?.percurso).includes('XX'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, ciot: { ciot: '123', cnpjCpf: '111' } } });
confere('CIOT e CPF/CNPJ inválidos', r.status === 422 && r.corpo?.['ciot.ciot'] && r.corpo?.['ciot.cnpjCpf'], `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, pedagio: { numeroComprovante: 'abc', valor: 10, tipoValePedagio: '02' } } });
confere('vale-pedágio sem fornecedor, comprovante e tipo inválidos', r.status === 422 && r.corpo?.['pedagio.fornecedorPedagioId'] && r.corpo?.['pedagio.numeroComprovante'] && r.corpo?.['pedagio.tipoValePedagio'], `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, pagamento: { nome: 'Contratante', cnpjCpf: '11222333000181', valorContrato: 1000,
    indicadorFormaPagamento: '1', componentes: [{ tipo: '01', valor: 1000 }], prazos: [{ numeroParcela: 1, dataVencimento: '2026-12-30', valorParcela: 400 }] } } });
confere('pagamento sem banco e parcelas que não fecham', r.status === 422 && r.corpo?.['pagamento.banco'] && r.corpo?.['pagamento.prazos'], `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, seguros: [{ seguradoraId, responsavelSeguro: 2 }] } });
confere('seguro do contratante sem CPF/CNPJ', r.status === 422 && r.corpo?.seguros, `${r.status} ${JSON.stringify(r.corpo)}`);
const cteErroOutro = Number(sql(`select d.id from documentos d join ctes c on c.documento_id=d.id where d.tipo='CTE' and d.status='ERRO' and d.empresa_id=${empresaId} order by d.id desc limit 1`) || 0);
if (cteErroOutro) {
    r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: { ...sugerido, documentos: [{ documentoId: cteErroOutro }] } });
    confere('CT-e não autorizado recusado', r.status === 422 && String(r.corpo?.documentos).includes('não está autorizado'), `${r.status} ${JSON.stringify(r.corpo)}`);
}
r = await chamar('POST', '/emissor/mdfe/emitir', { token: outra, corpo: sugerido });
confere('CT-e de outra empresa recusado', r.status === 422 && String(r.corpo?.documentos).includes('não foi encontrado') || r.status === 400, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Emissão, MDF-e com erro e CT-e já manifestado');
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: sugerido });
confere('formulário completo passa a validação e o emissor fora do ar devolve a rejeição estruturada', r.status === 400 && r.corpo?.documento, `${r.status} ${JSON.stringify(r.corpo)}`);
const mdfeId = r.corpo?.documento;
r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rotaId}`, { token: admin });
confere('a sugestão mostra o MDF-e com erro e o formulário enviado', r.corpo?.manifestos?.[0]?.documento?.id === mdfeId && r.corpo?.manifestos?.[0]?.documento?.status === 'ERRO'
    && r.corpo?.manifestos?.[0]?.documento?.formularioDisponivel && r.corpo?.manifestos?.[0]?.mdfe?.documentos?.[0]?.documentoId === cteId && r.corpo?.manifestos?.[0]?.pendencias?.length === 0, JSON.stringify(r.corpo?.manifestos?.[0]));
confere('MDF-e com erro não prende o CT-e', !r.corpo?.ctes?.find(c => c.documentoId === cteId)?.mdfeNumero);
r = await chamar('GET', '/emissor/mdfe/ctes-disponiveis', { token: admin });
confere('CT-e de MDF-e com erro continua disponível', r.corpo?.some(c => c.documentoId === cteId));

sql(`update documentos set status='AUTORIZADO', chave='23261211222333000181580010000001001000001001' where id=${mdfeId}`);
r = await chamar('GET', '/emissor/mdfe/ctes-disponiveis', { token: admin });
confere('CT-e de MDF-e autorizado sai dos disponíveis', !r.corpo?.some(c => c.documentoId === cteId));
r = await chamar('GET', `/emissor/mdfe/sugestao?rotaId=${rotaId}`, { token: admin });
confere('a lista da rota mostra em qual MDF-e o CT-e está', r.corpo?.ctes?.find(c => c.documentoId === cteId)?.mdfeDocumentoId === mdfeId, JSON.stringify(r.corpo?.ctes));
r = await chamar('POST', '/emissor/mdfe/emitir', { token: admin, corpo: sugerido });
confere('segundo MDF-e com o mesmo CT-e recusado', r.status === 422 && String(r.corpo?.documentos).includes('já está no MDF-e'), `${r.status} ${JSON.stringify(r.corpo)}`);

sql(`update documentos set status='PENDENTE', updated_at=(now() at time zone 'utc') - interval '10 minutes' where id=${mdfeId}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/reenviar`, { token: admin, corpo: sugerido });
confere('reenvio do envio interrompido não é barrado pelos próprios CT-es', r.status === 400 && r.corpo?.documento === mdfeId, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/mdfe/${mdfeId}/reenviar`, { token: admin, corpo: { ...sugerido, condutores: [] } });
confere('reenvio também valida o formulário', r.status === 422 && r.corpo?.condutores, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
