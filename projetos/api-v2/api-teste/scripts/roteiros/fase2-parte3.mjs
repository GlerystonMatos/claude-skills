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
sql(`delete from seguradoras where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from fornecedores_pedagio where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));
     delete from naturezas_operacao where empresa_id in (select id from empresas where login in ('testedocs','outraemp'));`);

console.log('Seguradoras');
let r = await chamar('POST', '/emissor/seguradoras', { token: admin, corpo: { nome: 'Seguradora', ativo: true, apolice: '123456789012345678901' } });
confere('sem responsável, sem CNPJ e apólice longa: 422', r.status === 422 && r.corpo?.responsavel && r.corpo?.cnpj && r.corpo?.apolice, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/seguradoras', { token: admin, corpo: { nome: 'Seguradora', cnpj: '11222333000180', responsavel: 'EMITENTE', ativo: true } });
confere('CNPJ inválido: 422', r.status === 422 && r.corpo?.cnpj, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/seguradoras', { token: admin, corpo: { nome: ' Seguradora X ', cnpj: '11.222.333/0001-81', apolice: 'AP-1', responsavel: 'EMITENTE', ativo: true } });
const seg = r.corpo?.id;
confere('seguradora criada (CNPJ só dígitos, nome sem espaços)', r.status === 201 && r.corpo.cnpj === '11222333000181' && r.corpo.nome === 'Seguradora X', `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/seguradoras', { token: admin, corpo: { nome: 'Seguradora X', cnpj: '11444777000161', responsavel: 'TOMADOR', ativo: true } });
confere('nome repetido: 422', r.status === 422 && r.corpo?.nome, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('PUT', `/emissor/seguradoras/${seg}`, { token: admin, corpo: { nome: 'Seguradora X', cnpj: '11222333000181', apolice: 'AP-2', responsavel: 'TOMADOR', ativo: true } });
confere('alterar mantendo o nome funciona', r.status === 200 && r.corpo.apolice === 'AP-2' && r.corpo.responsavel === 'TOMADOR', `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Fornecedores de vale-pedágio');
r = await chamar('POST', '/emissor/fornecedores-pedagio', { token: admin, corpo: { nome: 'Tag', cnpj: '123', ativo: true } });
confere('CNPJ inválido: 422', r.status === 422 && r.corpo?.cnpj, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/fornecedores-pedagio', { token: admin, corpo: { nome: 'Tag Pedágio', cnpj: '11.444.777/0001-61', ativo: true } });
const forn = r.corpo?.id;
confere('fornecedor criado com CNPJ só em dígitos', r.status === 201 && r.corpo.cnpj === '11444777000161', `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/fornecedores-pedagio', { token: admin, corpo: { nome: 'Outro', cnpj: '11444777000161', ativo: true } });
confere('CNPJ repetido: 422', r.status === 422 && r.corpo?.cnpj, `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Naturezas de operação');
r = await chamar('POST', '/emissor/naturezas', { token: admin, corpo: { descricao: 'X'.repeat(61), cfop: 1234, ativo: true } });
confere('descrição longa e CFOP fora da faixa: 422', r.status === 422 && r.corpo?.descricao && r.corpo?.cfop, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/naturezas', { token: admin, corpo: { descricao: 'Prestação de serviço de transporte', ativo: true } });
confere('sem CFOP: 422', r.status === 422 && r.corpo?.cfop, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('POST', '/emissor/naturezas', { token: admin, corpo: { descricao: ' Prestação de serviço de transporte ', cfop: 6353, ativo: true } });
const nat = r.corpo?.id;
confere('natureza criada', r.status === 201 && r.corpo.cfop === 6353 && r.corpo.descricao === 'Prestação de serviço de transporte', `${r.status} ${JSON.stringify(r.corpo)}`);

console.log('Permissões e exclusões');
r = await chamar('POST', '/emissor/naturezas', { token: app, corpo: { descricao: 'X', cfop: 5353 } });
confere('usuário do app não cadastra (403)', r.status === 403);
r = await chamar('GET', '/emissor/seguradoras', { token: app });
confere('usuário do app não lista (403)', r.status === 403);
r = await chamar('DELETE', `/emissor/naturezas/${nat}`, { token: admin });
confere('natureza sem uso é excluída', r.status === 204, `${r.status} ${r.corpo}`);
r = await chamar('DELETE', `/emissor/fornecedores-pedagio/${forn}`, { token: admin });
confere('fornecedor sem uso é excluído', r.status === 204, `${r.status} ${r.corpo}`);
r = await chamar('DELETE', `/emissor/seguradoras/${seg}`, { token: admin });
confere('seguradora sem uso é excluída', r.status === 204, `${r.status} ${r.corpo}`);
r = await chamar('DELETE', `/emissor/seguradoras/999999`, { token: admin });
confere('excluir inexistente: 400 com mensagem (não 500)', r.status === 400, `${r.status} ${r.corpo}`);

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
