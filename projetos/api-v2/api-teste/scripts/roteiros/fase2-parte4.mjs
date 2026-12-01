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
const empresaId = sql(`select id from empresas where login='testedocs'`);
sql(`delete from veiculos_complemento where veiculo_id in (select id from veiculos where empresa_id=${empresaId});
     delete from veiculos where empresa_id=${empresaId};`);
const modelo = sql(`select id || ',' || marca_veiculo_id from modelos_veiculos limit 1`).split(',').map(Number);
const tipoId = Number(sql(`select id from tipos_veiculos limit 1`));
const base = { placa: 'TST1A23', marca_id: modelo[1], modelo_id: modelo[0], tipo_id: tipoId, situacao_veiculo: 'ATIVO' };
const tracao = { tipo: 'TRACAO', tara: 8000, capacidade_kg: 20000, tipo_rodado: '03', tipo_carroceria: '02', uf: 'CE' };
const qtdComplementos = (id) => sql(`select count(*) from veiculos_complemento where veiculo_id=${id}`);

console.log('Veículo sem dados para documentos');
let r = await chamar('POST', '/frota/veiculos', { token: admin, corpo: { veiculo: base } });
const v1 = r.corpo?.veiculo?.id;
confere('cria veículo sem complemento (tela antiga continua funcionando)', r.status === 201 && v1, `${r.status} ${JSON.stringify(r.corpo).slice(0, 200)}`);

console.log('Validações do complemento');
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, complemento: { tipo: 'TRACAO', tara: 0, tipo_rodado: '09', uf: 'XX' } } } });
confere('tara, rodado, carroceria e UF inválidos: 422 com campos complemento.*',
    r.status === 422 && r.corpo?.['complemento.tara'] && r.corpo?.['complemento.tipoRodado'] && r.corpo?.['complemento.tipoCarroceria'] && r.corpo?.['complemento.uf'],
    `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, complemento: { tipo: 'REBOQUE', tara: 5000, tipo_carroceria: '01' } } } });
confere('reboque sem capacidade em kg: 422', r.status === 422 && r.corpo?.['complemento.capacidadeKg'], `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, complemento: { ...tracao, proprietario_cnpj_cpf: '123', proprietario_rntrc: '1' } } } });
confere('proprietário incompleto: 422 (documento, nome, RNTRC, tipo, UF)',
    r.status === 422 && r.corpo?.['complemento.proprietarioCnpjCpf'] && r.corpo?.['complemento.proprietarioNome'] && r.corpo?.['complemento.proprietarioRntrc']
    && r.corpo?.['complemento.proprietarioTipo'] && r.corpo?.['complemento.proprietarioUf'], `${r.status} ${JSON.stringify(r.corpo)}`);
confere('nenhum complemento gravado depois dos erros', qtdComplementos(v1) === '0');

console.log('Gravação e edição');
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, complemento: { ...tracao, proprietario_cnpj_cpf: '529.982.247-25',
    proprietario_rntrc: '12345678', proprietario_nome: 'TAC Teste', proprietario_tipo: 0, proprietario_uf: 'CE' } } } });
confere('complemento válido gravado (documento do proprietário só dígitos)', r.status === 200 && r.corpo?.veiculo?.complemento?.tara === 8000
    && r.corpo.veiculo.complemento.proprietario_cnpj_cpf === '52998224725', `${r.status} ${JSON.stringify(r.corpo).slice(0, 400)}`);
const complementoId = r.corpo?.veiculo?.complemento?.id;
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, placa: 'TST1A24' } } });
confere('editar sem mandar o complemento NÃO apaga os dados (antes apagava)', r.status === 200 && qtdComplementos(v1) === '1'
    && r.corpo?.veiculo?.complemento?.tara === 8000, `${r.status} ${qtdComplementos(v1)} ${JSON.stringify(r.corpo?.veiculo?.complemento)}`);
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, complemento: { ...tracao, tara: 9000 } } } });
confere('mandar o complemento sem id atualiza o mesmo registro (sem erro de duplicidade)', r.status === 200 && qtdComplementos(v1) === '1'
    && r.corpo?.veiculo?.complemento?.id === complementoId && r.corpo.veiculo.complemento.tara === 9000, `${r.status} ${JSON.stringify(r.corpo).slice(0, 300)}`);
confere('tirar o proprietário limpa os campos dele', r.corpo?.veiculo?.complemento?.proprietario_cnpj_cpf == null);

console.log('Complemento antigo incompleto');
sql(`update veiculos_complemento set tipo_rodado = null where veiculo_id = ${v1}`);
r = await chamar('PUT', `/frota/veiculos/${v1}`, { token: admin, corpo: { veiculo: { ...base, placa: 'TST1A25' } } });
confere('veículo com complemento antigo incompleto continua editável sem mandar o complemento', r.status === 200, `${r.status} ${JSON.stringify(r.corpo)}`);
r = await chamar('GET', '/frota/veiculos?size=50', { token: admin });
const lista = r.corpo?.veiculos?.content ?? [];
confere('a lista traz o complemento (para a coluna "Documentos")', lista.some(v => v.id === v1 && v.complemento?.tara === 9000), JSON.stringify(lista).slice(0, 300));

console.log(`\nResultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
