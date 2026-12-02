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
const fortaleza = Number(sql(`select id from cidades where codigo_municipio='2304400'`));

sql(`delete from autorizados_xml where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from participante_enderecos where participante_id in (select id from participantes where empresa_id in (select id from empresas where login in ('testedocs','outraemp')));
     delete from participantes where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from motoristas where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));`);

console.log('Participantes');
const base = { cnpjCpf: '11.222.333/0001-81', nome: '  Cliente Teste  ', papelTomador: 'CONTRIBUINTE_ICMS', inscricaoEstadual: '061234567', ativo: true };
let r = await chamar('POST', '/emissor/participantes', { token: admin, corpo: { ...base, cnpjCpf: '11222333000180', papelTomador: null, email: 'x@' } });
confere('CNPJ inválido, sem contribuinte e e-mail inválido: 422 com os campos', r.status === 422 && r.corpo?.cnpjCpf && r.corpo?.papelTomador && r.corpo?.email, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/participantes', { token: admin, corpo: base });
const p1 = r.corpo?.id;
confere('cria com CNPJ formatado (grava só dígitos, tipo JURIDICA, nome sem espaços)', r.status === 201 && r.corpo.cnpjCpf === '11222333000181' && r.corpo.tipoPessoa === 'JURIDICA' && r.corpo.nome === 'Cliente Teste', `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/participantes', { token: admin, corpo: { ...base, nome: 'Duplicado' } });
confere('CNPJ repetido na empresa: 422', r.status === 422 && String(r.corpo?.cnpjCpf).includes('Já existe'), `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/participantes', { token: outra, corpo: base });
confere('o mesmo CNPJ pode existir em outra empresa', r.status === 201, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/participantes', { token: admin, corpo: { cnpjCpf: '529.982.247-25', nome: 'Pessoa Física', papelTomador: 'NAO_CONTRIBUINTE', ativo: true } });
const p2 = r.corpo?.id;
confere('cria pessoa física (tipo FISICA)', r.status === 201 && r.corpo.tipoPessoa === 'FISICA');
r = await chamar('PUT', `/emissor/participantes/${p2}`, { token: admin, corpo: { cnpjCpf: '11222333000181', nome: 'Pessoa Física', papelTomador: 'NAO_CONTRIBUINTE', ativo: true } });
confere('alterar para um CNPJ já usado: 422', r.status === 422, `${r.status}`);
r = await chamar('PUT', `/emissor/participantes/${p1}`, { token: admin, corpo: { ...base, nome: 'Cliente Alterado' } });
confere('alterar mantendo o próprio CNPJ funciona', r.status === 200 && r.corpo.nome === 'Cliente Alterado', `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Endereços');
r = await chamar('POST', `/emissor/participantes/${p1}/enderecos`, { token: admin, corpo: { tipo: 'PRINCIPAL' } });
confere('endereço vazio: 422 com município, logradouro e bairro', r.status === 422 && r.corpo?.cidadeId && r.corpo?.logradouro && r.corpo?.bairro, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/participantes/${p1}/enderecos`, { token: admin, corpo: { tipo: 'PRINCIPAL', cidadeId: fortaleza, cep: '60160-230', logradouro: 'Rua X', bairro: 'Aldeota', numero: '10' } });
const e1 = r.corpo?.id;
confere('endereço principal criado, com município, UF e IBGE', r.status === 201 && r.corpo.municipio?.toUpperCase() === 'FORTALEZA' && r.corpo.uf === 'CE' && r.corpo.codigoMunicipio === '2304400' && r.corpo.cep === '60160230', `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', `/emissor/participantes/${p1}/enderecos`, { token: admin, corpo: { tipo: 'PRINCIPAL', cidadeId: fortaleza, logradouro: 'Rua Y', bairro: 'Centro' } });
confere('segundo endereço principal é recusado', r.status === 400 && String(r.corpo).includes('principal'), `${r.status} ${r.corpo}`);
r = await chamar('POST', `/emissor/participantes/${p1}/enderecos`, { token: admin, corpo: { tipo: 'ENTREGA', cidadeId: 999999, logradouro: 'Rua Y', bairro: 'Centro' } });
confere('município inexistente: 422', r.status === 422 && r.corpo?.cidadeId, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('GET', `/emissor/participantes/busca?termo=alterado`, { token: admin });
confere('busca pelo nome traz o endereço com o município', r.status === 200 && r.corpo.total === 1 && r.corpo.itens[0].enderecos[0].municipio?.toUpperCase() === 'FORTALEZA', JSON.stringify(r.corpo).slice(0, 300));
r = await chamar('GET', `/emissor/participantes/busca?termo=529.982`, { token: admin });
confere('busca por parte do CPF', r.corpo?.total === 1 && r.corpo.itens[0].id === p2, JSON.stringify(r.corpo).slice(0, 200));
r = await chamar('GET', `/emissor/participantes/busca?tamanho=1`, { token: admin });
confere('paginação da busca', r.corpo?.itens?.length === 1 && r.corpo.total === 2);
r = await chamar('GET', `/emissor/participantes/busca`, { token: outra });
confere('outra empresa só vê o próprio participante', r.corpo?.total === 1);

console.log('Exclusões protegidas');
const cteId = sql(`select c.id from ctes c join documentos d on d.id=c.documento_id where d.empresa_id=${empresaId} limit 1`);
if (cteId) {
    sql(`insert into cte_participantes (cte_id, papel, participante_id, endereco_id, created_at, updated_at) values (${cteId}, 'TOMADOR', ${p1}, ${e1}, now(), now())`);
    r = await chamar('DELETE', `/emissor/participantes/${p1}/enderecos/${e1}`, { token: admin });
    confere('endereço usado em CT-e não é excluído', r.status === 400 && String(r.corpo).includes('já foi usado'), `${r.status} ${r.corpo}`);
    r = await chamar('DELETE', `/emissor/participantes/${p1}`, { token: admin });
    confere('participante usado em CT-e não é excluído (sugere inativar)', r.status === 400 && String(r.corpo).includes('Inative'), `${r.status} ${r.corpo}`);
} else {
    console.log('  (sem CT-e na base de teste: proteção conferida pelo autorizado a baixar XML)');
}
r = await chamar('DELETE', `/emissor/participantes/${p2}`, { token: admin });
confere('participante sem uso é excluído', r.status === 204, `${r.status} ${r.corpo}`);

console.log('Motoristas');
r = await chamar('POST', '/emissor/motoristas', { token: admin, corpo: { nome: 'Motorista', cpf: '52998224726', rntrc: '123', ativo: true } });
confere('CPF e RNTRC inválidos: 422', r.status === 422 && r.corpo?.cpf && r.corpo?.rntrc, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/motoristas', { token: admin, corpo: { nome: ' João ', cpf: '529.982.247-25', rntrc: '12345678', telefone: '(85) 99999-0000', ativo: true } });
const m1 = r.corpo?.id;
confere('motorista criado com dígitos', r.status === 201 && r.corpo.cpf === '52998224725' && r.corpo.telefone === '85999990000' && r.corpo.nome === 'João', `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/motoristas', { token: admin, corpo: { nome: 'Outro', cpf: '52998224725', ativo: true } });
confere('CPF repetido: 422', r.status === 422 && r.corpo?.cpf, `${r.status} ${JSON.stringify(r.corpo)}`);
const mdfeId = sql(`select m.id from mdfes m join documentos d on d.id=m.documento_id where d.empresa_id=${empresaId} limit 1`);
if (mdfeId) {
    sql(`insert into mdfe_condutores (mdfe_id, motorista_id, created_at, updated_at) values (${mdfeId}, ${m1}, now(), now())`);
    r = await chamar('DELETE', `/emissor/motoristas/${m1}`, { token: admin });
    confere('motorista usado em MDF-e não é excluído', r.status === 400 && String(r.corpo).includes('Inative'), `${r.status} ${r.corpo}`);
}
r = await chamar('POST', '/emissor/motoristas', { token: app, corpo: { nome: 'X', cpf: '52998224725' } });
confere('usuário do app não cadastra motorista (403)', r.status === 403);

console.log('Autorizados a baixar XML');
r = await chamar('POST', '/emissor/autorizados-xml', { token: admin, corpo: { participanteId: 999999, nome: 'Contador', cnpjCpf: '123', ativo: true } });
confere('participante inexistente e CNPJ inválido: 422', r.status === 422 && r.corpo?.participanteId && r.corpo?.cnpjCpf, `${r.status} ${JSON.stringify(r.corpo)}`);
const pOutra = sql(`select id from participantes where empresa_id=(select id from empresas where login='outraemp') limit 1`);
r = await chamar('POST', '/emissor/autorizados-xml', { token: admin, corpo: { participanteId: Number(pOutra), nome: 'Contador', cnpjCpf: '11.444.777/0001-61', ativo: true } });
confere('participante de outra empresa: 422', r.status === 422 && r.corpo?.participanteId, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/autorizados-xml', { token: admin, corpo: { participanteId: p1, nome: 'Contador', cnpjCpf: '11.444.777/0001-61', ativo: true } });
confere('autorizado criado com CNPJ só em dígitos', r.status === 201 && r.corpo.cnpjCpf === '11444777000161', `${r.status} ${JSON.stringify(r.corpo)}`);
if (!cteId) {
    r = await chamar('DELETE', `/emissor/participantes/${p1}`, { token: admin });
    confere('participante com autorizado não é excluído (sugere inativar)', r.status === 400 && String(r.corpo).includes('Inative'), `${r.status} ${r.corpo}`);
}

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
