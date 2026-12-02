import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const API = process.env.API || 'http://localhost:3999';
const DIR = fileURLToPath(new URL('./dados', import.meta.url));
const PSQL = process.env.PSQL;
const sql = (c) => execFileSync(PSQL, ['-h', 'localhost', '-U', 'postgres', '-d', 'narota_api_teste_documentos', '-Atc', c],
    { env: process.env, encoding: 'utf8' }).trim().split(String.fromCharCode(10))[0].trim();

let ok = 0, falhas = 0;
const confere = (nome, cond, det = '') => { if (cond) { ok++; console.log(`  ok    ${nome}`); } else { falhas++; console.log(`  FALHA ${nome} ${det}`); } };

async function chamar(metodo, caminho, { token, corpo, form } = {}) {
    const headers = { ...(token ? { Authorization: token } : {}), ...(form ? {} : { 'Content-Type': 'application/json' }) };
    const r = await fetch(API + caminho, { method: metodo, headers, body: form ?? (corpo === undefined ? undefined : JSON.stringify(corpo)) });
    const tipo = r.headers.get('content-type') || '';
    return { status: r.status, corpo: tipo.includes('json') ? await r.json().catch(() => null) : await r.text() };
}
async function login(u, e, s) {
    const r = await fetch(`${API}/token`, { headers: { Authorization: 'Basic ' + Buffer.from(`${u}@${e}:${s}`).toString('base64') } });
    return 'Token ' + (await r.json()).usuario.auth_token;
}

const admin = await login('testedocs', 'testedocs', 'testedocs@123');
const app = await login('motorista', 'testedocs', 'testedocs@123');
const empresaId = sql(`select id from empresas where login='testedocs'`);
const emitenteId = sql(`select id from empresas_emitentes where empresa_id=${empresaId}`);
const cidadeFortaleza = sql(`select id from cidades where codigo_municipio='2304400'`);

console.log('Municípios');
let r = await chamar('GET', '/emissor/municipios?codigo=2304400', { token: admin });
confere('busca pelo código IBGE', r.status === 200 && r.corpo[0]?.nome?.toUpperCase() === 'FORTALEZA' && r.corpo[0]?.uf === 'CE', JSON.stringify(r.corpo));
r = await chamar('GET', '/emissor/municipios?termo=sao%20paulo', { token: admin });
confere('busca pelo nome sem acento encontra São Paulo', r.corpo?.some(m => m.codigoMunicipio === '3550308'), JSON.stringify(r.corpo?.slice(0, 3)));
r = await chamar('GET', '/emissor/municipios?termo=a', { token: admin });
confere('termo com menos de 2 letras devolve vazio', Array.isArray(r.corpo) && r.corpo.length === 0);
r = await chamar('GET', '/emissor/municipios?termo=santa', { token: admin });
confere('no máximo 20 resultados', r.corpo?.length === 20, `${r.corpo?.length}`);
r = await chamar('GET', '/emissor/municipios?termo=fortal', { token: app });
confere('usuário do app sem permissão recebe 403', r.status === 403);

console.log('Emitente');
r = await chamar('GET', '/emissor/emitentes', { token: admin });
confere('lista o emitente da empresa', r.status === 200 && r.corpo.length === 1 && r.corpo[0].tpAmb === 2);
const base = { razaoSocial: 'Emitente Teste', tipoPessoa: 'JURIDICA', cnpjCpf: '11222333000181', codigoRegimeTributario: 3, modalPadrao: '01',
    serieCte: 1, serieMdfe: 1, tipoEmissaoPadrao: 1, tipoAmbiente: 2, indicadorNegociavel: false, cidadeId: Number(cidadeFortaleza),
    logradouro: 'Rua A', bairro: 'Centro', inscricaoEstadual: '061234567' };
r = await chamar('PUT', `/emissor/emitentes/${emitenteId}`, { token: admin, corpo: { ...base, razaoSocial: '', cnpjCpf: '123', tipoAmbiente: 5 } });
confere('validação devolve 422 com os campos', r.status === 422 && r.corpo?.razaoSocial && r.corpo?.cnpjCpf && r.corpo?.tipoAmbiente, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('PUT', `/emissor/emitentes/${emitenteId}`, { token: admin, corpo: { ...base, razaoSocial: 'Nome Alterado', serieCte: 7 } });
confere('emissor fora do ar: mensagem clara ao salvar', r.status === 400 && /não respondeu/.test(String(r.corpo)), `${r.status} ${r.corpo}`);
confere('alteração desfeita quando o emissor falha', sql(`select razao_social || '|' || serie_cte from empresas_emitentes where id=${emitenteId}`) === 'Emitente Teste|1',
    sql(`select razao_social || '|' || serie_cte from empresas_emitentes where id=${emitenteId}`));
confere('numeração da série nova também desfeita', sql(`select count(*) from numeracao_documentos where empresa_emitente_id=${emitenteId} and serie=7`) === '0');
r = await chamar('POST', '/emissor/emitentes', { token: admin, corpo: { ...base, cnpjCpf: '11444777000161' } });
confere('cadastro novo com emissor fora do ar não grava nada', r.status === 400 && sql(`select count(*) from empresas_emitentes where empresa_id=${empresaId}`) === '1', `${r.status} ${r.corpo}`);
r = await chamar('PUT', `/emissor/emitentes/${emitenteId}`, { token: app, corpo: base });
confere('usuário do app não altera o emitente (403)', r.status === 403);

console.log('Numeração');
sql(`insert into numeracao_documentos (empresa_emitente_id, modelo, serie, ambiente, ultimo_numero, proximo_numero, created_at, updated_at)
     select ${emitenteId}, 57, 1, 2, 4, 5, now(), now() where not exists (select 1 from numeracao_documentos where empresa_emitente_id=${emitenteId} and modelo=57 and serie=1 and ambiente=2)`);
const numeracaoId = sql(`select id from numeracao_documentos where empresa_emitente_id=${emitenteId} and modelo=57 and serie=1 and ambiente=2`);
r = await chamar('GET', `/emissor/documentos/numeracao/emitente/${emitenteId}`, { token: admin });
confere('lista a numeração do emitente', r.status === 200 && r.corpo.some(n => n.id == numeracaoId));
r = await chamar('PUT', `/emissor/documentos/numeracao/${numeracaoId}`, { token: admin, corpo: { ultimoNumero: 2, proximoNumero: 3 } });
confere('não volta para número já usado', r.status === 400 && String(r.corpo).includes('já foi usado'), `${r.status} ${r.corpo}`);
r = await chamar('PUT', `/emissor/documentos/numeracao/${numeracaoId}`, { token: admin, corpo: { ultimoNumero: 10, proximoNumero: 5 } });
confere('próximo menor que o último é recusado (422)', r.status === 422, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('PUT', `/emissor/documentos/numeracao/${numeracaoId}`, { token: admin, corpo: { ultimoNumero: 99, proximoNumero: 100 } });
confere('avança a numeração', r.status === 200 && r.corpo.proximoNumero === 100, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Certificado');
const enviar = async (arquivo, senha) => {
    const form = new FormData();
    if (arquivo) form.append('pfx', new Blob([readFileSync(`${DIR}/${arquivo}`)]), arquivo);
    if (senha !== undefined) form.append('senha', senha);
    return chamar('POST', `/emissor/certificados/emitente/${emitenteId}`, { token: admin, form });
};
r = await enviar(null, 'x');
confere('sem arquivo: mensagem clara', r.status === 400 && String(r.corpo).includes('Selecione o arquivo'), `${r.status} ${r.corpo}`);
r = await enviar('cert-valido.pfx', '');
confere('sem senha: mensagem clara', r.status === 400 && String(r.corpo).includes('senha'), `${r.status} ${r.corpo}`);
r = await enviar('cert-valido.pfx', 'errada');
confere('senha errada: mensagem clara', r.status === 400 && String(r.corpo).includes('senha está correta'), `${r.status} ${r.corpo}`);
r = await enviar('cert-vencido.pfx', 'senha123');
confere('certificado vencido é recusado', r.status === 400 && String(r.corpo).includes('venceu em'), `${r.status} ${r.corpo}`);
sql(`delete from certificados where empresa_emitente_id=${emitenteId}`);
sql(`insert into certificados (empresa_emitente_id, nome_arquivo, validade_inicio, validade_fim, ativo, created_at, updated_at)
     values (${emitenteId}, 'anterior.pfx', now() - interval '10 days', now() + interval '300 days', true, now(), now())`);
r = await enviar('cert-valido.pfx', 'senha123');
confere('certificado válido com emissor fora do ar: mensagem clara', r.status === 400 && /não respondeu/.test(String(r.corpo)), `${r.status} ${r.corpo}`);
confere('o certificado anterior continua ativo depois da falha', sql(`select string_agg(nome_arquivo || ':' || ativo, ',') from certificados where empresa_emitente_id=${emitenteId}`) === 'anterior.pfx:true',
    sql(`select string_agg(nome_arquivo || ':' || ativo, ',') from certificados where empresa_emitente_id=${emitenteId}`));
r = await chamar('GET', `/emissor/certificados/emitente/${emitenteId}`, { token: admin });
confere('lista o certificado ativo', r.status === 200 && r.corpo.length === 1 && r.corpo[0].ativo === true);

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
