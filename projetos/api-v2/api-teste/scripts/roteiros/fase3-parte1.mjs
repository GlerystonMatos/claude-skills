import { execFileSync } from 'node:child_process';
import { randomUUID } from 'node:crypto';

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
const usuarioId = sql(`select id from usuarios where login='testedocs' and empresa_id=${empresaId}`);
const emitenteId = sql(`select id from empresas_emitentes where empresa_id=${empresaId}`);
sql(`update empresas_emitentes set codigo_regime_tributario = 1, empresa_emissor_id = coalesce(empresa_emissor_id, gen_random_uuid()) where id=${emitenteId}`);
sql(`insert into numeracao_documentos (empresa_emitente_id, modelo, serie, ambiente, ultimo_numero, proximo_numero, created_at, updated_at)
     select ${emitenteId}, 57, 1, 2, 199, 200, now(), now() where not exists (select 1 from numeracao_documentos where empresa_emitente_id=${emitenteId} and modelo=57 and serie=1 and ambiente=2)`);
const tipoRomaneio = sql(`insert into tipos_romaneios (id, descricao, empresa_id, created_at, updated_at)
     values (nextval('tipos_romaneios_id_seq'), 'Entrega', ${empresaId}, now(), now()) returning id`);

const fortaleza = Number(sql(`select id from cidades where codigo_municipio='2304400'`));
const recife = Number(sql(`select id from cidades where codigo_municipio='2611606'`));
async function participante(cnpj, nome, cidadeId) {
    const r = await chamar('POST', '/emissor/participantes', { token: admin, corpo: { cnpjCpf: cnpj, nome, papelTomador: 'CONTRIBUINTE_ICMS', inscricaoEstadual: '061234567', ativo: true } });
    const id = r.corpo?.id ?? Number(sql(`select id from participantes where empresa_id=${empresaId} and cnpj_cpf='${cnpj}'`));
    await chamar('POST', `/emissor/participantes/${id}/enderecos`, { token: admin, corpo: { tipo: 'PRINCIPAL', cidadeId, logradouro: 'Rua A', bairro: 'Centro', numero: '1' } });
    return id;
}
const remetente = await participante('11222333000181', 'Remetente SA', fortaleza);
const destinatario = await participante('11444777000161', 'Destinatario Ltda', recife);
await chamar('POST', '/emissor/naturezas', { token: admin, corpo: { descricao: 'Transporte dentro do estado', cfop: 5353, ativo: true } });
await chamar('POST', '/emissor/naturezas', { token: admin, corpo: { descricao: 'Transporte para outro estado', cfop: 6353, ativo: true } });
const natureza6353 = Number(sql(`select id from naturezas_operacao where empresa_id=${empresaId} and cfop=6353 limit 1`));

console.log('Rota com dois romaneios');
const romaneio = (codigo, extras) => ({
    codigo, tipos_romaneio_id: Number(tipoRomaneio), comecar_em: new Date().toISOString(), peso: 120.5, volume: 3, quantidade: 3, valor: 5000,
    destinatario: { nome: 'Destinatario Ltda', cnpj: '11444777000161' },
    endereco: { cep: '50030230', rua: 'Rua B', numero: 10, bairro: 'Recife Antigo', cidade: 'Recife', uf: 'PE' },
    ...extras
});
const codigoRota = 'RT-CTE-' + Date.now();
let r = await chamar('POST', '/rotas/manuais', { token: admin, corpo: { rota: {
    codigo: codigoRota, usuario_id: Number(usuarioId), comecar_em: new Date().toISOString(), emissao: new Date().toISOString(),
    cidade_origem: 'Fortaleza', uf_origem: 'CE', placa: 'TST1A25', distancia_prevista: 800,
    romaneios: [
        romaneio(codigoRota + '-01', { remetente: { nome: 'Remetente SA', cnpj: '11222333000181' }, tomador: { nome: 'Remetente SA', cnpj: '11222333000181' } }),
        romaneio(codigoRota + '-02', { remetente: { nome: 'Sem Cadastro', cnpj: '52998224725' } })
    ] } } });
const rota = r.corpo?.rota;
confere('rota criada com dois romaneios', r.status === 201 && rota?.romaneios?.length === 2, `${r.status} ${JSON.stringify(r.corpo).slice(0, 300)}`);
const rotaId = rota?.id;
const r1 = rota?.romaneios?.find(x => x.codigo.endsWith('-01'))?.id;
const chave = '23261111222333000181550010000000011000000010';
r = await chamar('POST', '/barras', { token: admin, corpo: { barra: { id: randomUUID(), codigo: chave, romaneio_id: r1 } } });
confere('NF-e gravada como barra do romaneio', r.status === 201 || r.status === 200, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Sugestões');
r = await chamar('GET', `/emissor/cte/sugestoes?rotaId=${rotaId}`, { token: admin });
confere('uma sugestão por romaneio', r.status === 200 && r.corpo?.length === 2, `${r.status} ${JSON.stringify(r.corpo).slice(0, 300)}`);
const s1 = r.corpo?.find(s => s.romaneioId === r1);
const s2 = r.corpo?.find(s => s.romaneioId !== r1);
confere('participantes do romaneio 1 resolvidos pelo CNPJ', s1?.cte?.remetenteId === remetente && s1?.cte?.destinatarioId === destinatario && s1?.cte?.tomadorId === remetente
    && s1?.cte?.remetenteEnderecoId && s1?.cte?.destinatarioEnderecoId, JSON.stringify(s1?.cte));
confere('origem Fortaleza/CE e destino Recife/PE pelo nome', s1?.cte?.codigoMunicipioOrigem === '2304400' && s1?.cte?.codigoMunicipioDestino === '2611606', JSON.stringify(s1?.cte));
confere('CFOP de outro estado (6353) escolhido', s1?.cte?.codigoFiscalOperacao === 6353 && s1?.cte?.naturezaOperacaoId === natureza6353, JSON.stringify(s1?.cte));
confere('NF-e da barra vira documento referenciado', s1?.cte?.documentosReferenciados?.[0]?.chaveNfe === chave);
confere('peso e volumes viram medidas e o valor vira valor da carga', s1?.cte?.carga?.medidas?.length === 2 && Number(s1?.cte?.carga?.valorTotal) === 5000, JSON.stringify(s1?.cte?.carga));
confere('emitente do Simples: ICMS SN sugerido', s1?.cte?.impostos?.icms?.icmsSn?.cst === '90', JSON.stringify(s1?.cte?.impostos));
confere('pendências do romaneio 1: só o valor da prestação e o produto predominante', s1?.pendencias?.length === 2 && s1.pendencias.some(p => p.includes('prestação')) && s1.pendencias.some(p => p.includes('produto predominante')), JSON.stringify(s1?.pendencias));
confere('romaneio 2: remetente sem cadastro, sem tomador e sem NF-e apontados', s2?.pendencias?.some(p => p.includes('Sem Cadastro')) && s2?.pendencias?.some(p => p.startsWith('Tomador'))
    && s2?.pendencias?.some(p => p.includes('NF-e')), JSON.stringify(s2?.pendencias));
r = await chamar('GET', `/emissor/cte/sugestoes?rotaId=${rotaId}`, { token: outra });
confere('rota de outra empresa recusada', r.status === 400 || r.status === 403, `${r.status} ${r.corpo}`);

console.log('Validação do formulário');
r = await chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: s1.cte });
confere('sem valor da prestação: 422 com os campos', r.status === 422 && r.corpo?.['prestacao.totalPrestacao'] && r.corpo?.['carga.produtoPredominante'], `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: { ...s1.cte, documentosReferenciados: [{ tipoDocumento: 'NFE', chaveNfe: '123' }] } });
confere('chave de NF-e inválida apontada', r.status === 422 && String(r.corpo?.documentosReferenciados).includes('inválida'), `${r.status} ${JSON.stringify(r.corpo)}`);
const completo = { ...s1.cte, prestacao: { totalPrestacao: 350, valorReceber: 350, componentes: [{ nome: 'FRETE PESO', valor: 350 }] },
    carga: { ...s1.cte.carga, produtoPredominante: 'Cosméticos' } };

console.log('Emissão e CT-e duplicado');
r = await chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: completo });
confere('formulário completo passa a validação e o emissor fora do ar devolve a rejeição estruturada', r.status === 400 && r.corpo?.documento, `${r.status} ${JSON.stringify(r.corpo)}`);
const documentoId = r.corpo?.documento;
const lista = await chamar('GET', '/emissor/documentos?tipo=CTE&comErro=true&tamanho=50', { token: admin });
const linha = lista.corpo?.itens?.find(i => i.id === documentoId);
const diferenca = Math.abs(new Date(linha?.dataEmissao).getTime() - Date.now());
confere('horário de emissão na lista é o momento real (sem deslocamento de fuso)', diferenca < 5 * 60 * 1000, `${linha?.dataEmissao} (${Math.round(diferenca / 60000)} min)`);
const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Fortaleza' }).format(new Date());
const doDia = await chamar('GET', `/emissor/documentos?tipo=CTE&inicio=${hoje}&fim=${hoje}&tamanho=50`, { token: admin });
confere('filtro pelo dia de hoje (Fortaleza) encontra o CT-e emitido agora', doDia.corpo?.itens?.some(i => i.id === documentoId), JSON.stringify(doDia.corpo).slice(0, 200));
r = await chamar('GET', `/emissor/cte/sugestoes?rotaId=${rotaId}`, { token: admin });
confere('a sugestão mostra o CT-e do romaneio com erro', r.corpo?.find(s => s.romaneioId === r1)?.documento?.status === 'ERRO', JSON.stringify(r.corpo?.find(s => s.romaneioId === r1)?.documento));
{
    const doc = r.corpo?.find(s => s.romaneioId === r1)?.documento;
    confere('a sugestão traz a última mensagem do envio com erro', !!doc?.ultimaMensagemRetorno, JSON.stringify(doc));
    const sugestaoComCte = r.corpo?.find(s => s.romaneioId === r1);
    confere('com CT-e criado, a linha mostra o formulário enviado e sem pendências', Number(sugestaoComCte?.cte?.prestacao?.totalPrestacao) === 350
        && sugestaoComCte?.cte?.carga?.produtoPredominante === 'Cosméticos' && sugestaoComCte?.pendencias?.length === 0, JSON.stringify(sugestaoComCte?.cte?.prestacao));
    confere('a sugestão indica que o CT-e pode ser corrigido', doc?.formularioDisponivel === true && doc?.envioTravado === false, JSON.stringify(doc));
}
r = await chamar('POST', '/emissor/cte/emitir', { token: admin, corpo: completo });
confere('segundo CT-e para o mesmo romaneio é recusado', r.status === 400 && String(r.corpo).includes('já tem o CT-e'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/cte/${documentoId}/reenviar`, { token: admin, corpo: completo });
confere('o reenvio do próprio CT-e não é barrado como duplicado', r.status === 400 && r.corpo?.documento === documentoId, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('GET', `/emissor/cte/${documentoId}/edicao`, { token: admin });
confere('a edição devolve o formulário completo enviado', r.status === 200 && Number(r.corpo?.prestacao?.totalPrestacao) === 350 && r.corpo?.carga?.produtoPredominante === 'Cosméticos', JSON.stringify(r.corpo).slice(0, 300));

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
