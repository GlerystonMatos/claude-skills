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
const proximoId = (tabela) => `(select greatest(coalesce(max(id), 0), 100000) + 1 from ${tabela})`;

const empresaId = sql(`select id from empresas where login='testedocs'`);
const outraEmpresaId = sql(`select id from empresas where login='outraemp'`);
const admin = await entrar('testedocs@testedocs', 'testedocs@123');
const outra = await entrar('outraemp@outraemp', 'outraemp@123');
confere('login das duas empresas', !!admin && !!outra);
const emitenteId = Number(sql(`select id from empresas_emitentes where empresa_id=${empresaId} order by id limit 1`));
const outroEmitenteId = Number(sql(`select id from empresas_emitentes where empresa_id=${outraEmpresaId} order by id limit 1`));
sql(`delete from emitentes_aliquotas where empresa_emitente_id=${emitenteId}; delete from emitentes_impostos where empresa_emitente_id=${emitenteId}`);
const caminho = `/emissor/emitentes/${emitenteId}/impostos`;
const valor = (lista, tipo, uf) => Number(lista?.find(a => a.tipo === tipo && (uf === undefined || a.uf === uf))?.aliquota);

console.log('Valores padrão sem configuração salva');
let r = await chamar('GET', caminho, { token: admin });
const aliquotas = r.corpo?.aliquotas ?? [];
confere('devolve padrão para emitente do Simples', r.status === 200 && r.corpo?.padrao === true && r.corpo?.tributacaoIcms === 'SN'
    && r.corpo?.cstIbsCbs === '000' && r.corpo?.classificacaoTributariaIbsCbs === '000001', `${r.status} ${texto(r)?.slice(0, 300)}`);
confere('ICMS dentro do CE usa a alíquota interna e para SP a interestadual', valor(aliquotas, 'ICMS', 'CE') === 20 && valor(aliquotas, 'ICMS', 'SP') === 12,
    `${valor(aliquotas, 'ICMS', 'CE')} ${valor(aliquotas, 'ICMS', 'SP')}`);
confere('CBS e IBS UF de referência', valor(aliquotas, 'CBS') === 0.9 && valor(aliquotas, 'IBS_UF', 'PE') === 0.1);
confere('nada é gravado ao consultar', sql(`select count(*) from emitentes_impostos where empresa_emitente_id=${emitenteId}`) === '0');

console.log('Escopo da empresa e permissões');
r = await chamar('GET', `/emissor/emitentes/${outroEmitenteId}/impostos`, { token: admin });
confere('emitente de outra empresa não é lido', r.status === 400, `${r.status} ${texto(r)}`);
r = await chamar('PUT', caminho, { token: outra, corpo: { tributacaoIcms: '00', aliquotas: [] } });
confere('outra empresa não grava no emitente', r.status === 400 && sql(`select count(*) from emitentes_impostos where empresa_emitente_id=${emitenteId}`) === '0',
    `${r.status} ${texto(r)}`);
const perfilVer = sql(`insert into perfils (descricao, empresa_id, created_at, updated_at, role_base)
    values ('Só ver documentos ${Date.now()}', ${empresaId}, now(), now(), 'APP_USER') returning id`);
sql(`insert into perfil_permissoes (perfil_id, permissao_id, created_at, updated_at)
    select ${perfilVer}, id, now(), now() from permissoes where nome='VISUALIZAR_DOCUMENTOS'`);
const existente = sql(`update usuarios set ativo=true, admin=false, perfil_id=${perfilVer}, auth_token=null where login='impostos1' and empresa_id=${empresaId} returning id`);
if (!existente)
    sql(`insert into usuarios (id, login, senha, nome, ativo, admin, administrador_narota, empresa_id, perfil_id, cpf, email, whatsapp_central, created_at, updated_at)
        select ${proximoId('usuarios')}, 'impostos1', u.senha, 'Usuário impostos1', true, false, false, u.empresa_id, ${perfilVer}, '52998224725',
               'impostos1@teste.local', '85999990000', now(), now()
          from usuarios u where u.login='testedocs' and u.empresa_id=${empresaId}`);
const leitor = await entrar('impostos1@testedocs', 'testedocs@123');
r = await chamar('GET', caminho, { token: leitor });
confere('quem só visualiza documentos lê os impostos', r.status === 200, `${r.status}`);
r = await chamar('PUT', caminho, { token: leitor, corpo: { tributacaoIcms: '00', aliquotas: [] } });
confere('quem só visualiza documentos não grava', r.status === 403, `${r.status}`);

console.log('Validações');
r = await chamar('PUT', caminho, { token: admin, corpo: { tributacaoIcms: 'XX', percentualReducaoBcIcms: 120, cstIbsCbs: '12', classificacaoTributariaIbsCbs: '1',
    aliquotas: [{ tipo: 'IBS_MUN', aliquota: 1, inicioVigencia: '2026-01-01' }, { tipo: 'ICMS', uf: 'ZZ', aliquota: 12, inicioVigencia: '2026-02-01', fimVigencia: '2026-01-01' }] } });
const msg = texto(r);
confere('rejeita tributação, percentuais, códigos, município, UF e vigência inválidos', r.status === 400
    && ['Tributação do ICMS inválida', 'Redução da base do ICMS deve estar entre 0 e 100', 'CST do IBS/CBS deve ter 3 dígitos',
        'classificação tributária do IBS/CBS deve ter 6 dígitos', 'IBS Município: escolha o município', 'UF inválida', 'fim da vigência é anterior']
        .every(t => msg.includes(t)), `${r.status} ${msg}`);
r = await chamar('PUT', caminho, { token: admin, corpo: { tributacaoIcms: '00', aliquotas: [
    { tipo: 'ICMS', uf: 'PE', aliquota: 12, inicioVigencia: '2026-01-01' },
    { tipo: 'ICMS', uf: 'pe', aliquota: 15, inicioVigencia: '2026-07-01' }] } });
confere('rejeita vigências sobrepostas da mesma UF', r.status === 400 && texto(r).includes('ICMS PE: há vigências sobrepostas'), `${r.status} ${texto(r)}`);

console.log('Gravação e sugestão');
const configuracao = { tributacaoIcms: '20', percentualReducaoBcIcms: 10, cstIbsCbs: ' 000 ', classificacaoTributariaIbsCbs: '000001', aliquotas: [
    { tipo: 'ICMS', uf: 'pe', aliquota: 12, aliquotaInterna: 20.5, percentualFcp: 2, inicioVigencia: '2026-01-01', fimVigencia: '2026-06-30' },
    { tipo: 'ICMS', uf: 'PE', aliquota: 15, aliquotaInterna: 20.5, inicioVigencia: '2026-07-01' },
    { tipo: 'ICMS', aliquota: 7, inicioVigencia: '2026-01-01' },
    { tipo: 'CBS', aliquota: 0.9, inicioVigencia: '2026-01-01' },
    { tipo: 'IBS_UF', uf: 'PE', aliquota: 0.1, aliquotaPadraoMunicipios: 0.05, inicioVigencia: '2026-01-01' },
    { tipo: 'IBS_MUN', codigoMunicipio: '2611606', municipio: 'Recife', aliquota: 0.07, inicioVigencia: '2026-01-01' }] };
r = await chamar('PUT', caminho, { token: admin, corpo: configuracao });
confere('grava a configuração', r.status === 200 && r.corpo?.padrao === false && r.corpo?.cstIbsCbs === '000' && r.corpo?.aliquotas?.length === 6,
    `${r.status} ${texto(r)?.slice(0, 300)}`);
confere('UF gravada em maiúsculas', sql(`select count(*) from emitentes_aliquotas where empresa_emitente_id=${emitenteId} and uf='PE' and tipo='ICMS'`) === '2');
r = await chamar('GET', caminho, { token: admin });
confere('a leitura devolve o que foi gravado', r.status === 200 && r.corpo?.padrao === false && r.corpo?.tributacaoIcms === '20'
    && Number(r.corpo?.percentualReducaoBcIcms) === 10 && r.corpo?.aliquotas?.length === 6);

const sugestao = (q) => chamar('GET', `/emissor/emitentes/impostos/sugestao?${q}`, { token: admin });
r = await sugestao('uf=PE&codigoMunicipio=2611606&data=2026-03-01');
confere('sugestão no 1º semestre usa a vigência antiga, FCP e IBS do município', r.status === 200 && Number(r.corpo?.aliquotaIcms) === 12
    && Number(r.corpo?.aliquotaInternaDestino) === 20.5 && Number(r.corpo?.percentualFcp) === 2 && Number(r.corpo?.aliquotaCbs) === 0.9
    && Number(r.corpo?.aliquotaIbsUf) === 0.1 && Number(r.corpo?.aliquotaIbsMun) === 0.07 && r.corpo?.tributacaoIcms === '20', `${r.status} ${texto(r)}`);
r = await sugestao('uf=pe&codigoMunicipio=2607901&data=2026-08-01');
confere('sugestão no 2º semestre usa a nova vigência e o padrão dos municípios', r.status === 200 && Number(r.corpo?.aliquotaIcms) === 15
    && r.corpo?.percentualFcp === null && Number(r.corpo?.aliquotaIbsMun) === 0.05, `${r.status} ${texto(r)}`);
r = await sugestao('uf=BA&data=2026-08-01');
confere('UF sem alíquota própria usa a das demais UFs e fica sem IBS UF', r.status === 200 && Number(r.corpo?.aliquotaIcms) === 7
    && r.corpo?.aliquotaIbsUf === null && r.corpo?.aliquotaIbsMun === null, `${r.status} ${texto(r)}`);

r = await chamar('PUT', caminho, { token: admin, corpo: { ...configuracao, aliquotas: configuracao.aliquotas.slice(3) } });
confere('nova gravação substitui as alíquotas', r.status === 200 && sql(`select count(*) from emitentes_aliquotas where empresa_emitente_id=${emitenteId}`) === '3'
    && sql(`select count(*) from emitentes_impostos where empresa_emitente_id=${emitenteId}`) === '1', `${r.status}`);

sql(`delete from emitentes_aliquotas where empresa_emitente_id=${emitenteId}; delete from emitentes_impostos where empresa_emitente_id=${emitenteId}`);
console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
