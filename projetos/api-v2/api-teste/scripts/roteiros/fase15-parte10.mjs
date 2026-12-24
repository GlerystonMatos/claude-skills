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

const empresaId = sql(`select id from empresas where login='testedocs'`);
const outraEmpresaId = sql(`select id from empresas where login='outraemp'`);
const admin = await entrar('testedocs@testedocs', 'testedocs@123');
const outra = await entrar('outraemp@outraemp', 'outraemp@123');
confere('login das duas empresas', !!admin && !!outra);
const exec = String(Date.now() % 1000000).padStart(6, '0');
const digito = (numeros, pesos) => { const r = numeros.reduce((s, n, i) => s + n * pesos[i], 0) % 11; return r < 2 ? 0 : 11 - r; };
function cnpj(base) {
    const n = [...String(base).padStart(8, '1'), '0', '0', '0', '1'].map(Number);
    n.push(digito(n, [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]));
    n.push(digito(n, [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]));
    return n.join('');
}
function chaveNfe(emitente, numero) {
    const base = `232612${emitente}55001${String(numero).padStart(9, '0')}1${String(numero).padStart(8, '0')}`;
    let peso = 2, soma = 0;
    for (let i = 42; i >= 0; i--) { soma += Number(base[i]) * peso; peso = peso === 9 ? 2 : peso + 1; }
    return base + (soma % 11 < 2 ? 0 : 11 - soma % 11);
}
const remetente = cnpj('41' + exec), destinatario = cnpj('42' + exec);
const parte = (documento, nome, extra = {}) => ({ documento, nome, nomeFantasia: null, inscricaoEstadual: '0123456', indicadorInscricao: '1', fone: '8533334444',
    email: 'contato@exemplo.com', logradouro: 'Rua das Notas', numero: '10', bairro: 'Centro', cep: '60000000', codigoMunicipio: '2304400',
    municipio: 'FORTALEZA', uf: 'CE', ...extra });
function gravarNota(chave, emitente, detalheExtra = {}, empresa = empresaId) {
    const dados = { chave, numero: '1', serie: '1', emitente: emitente.nome, destinatario: 'Destino', volumes: 3,
        detalhe: { emitente, destinatario: parte(destinatario, `Destino ${exec}`, { inscricaoEstadual: null, indicadorInscricao: '9' }), dataEmissao: '2026-12-20',
            valor: 1050, frete: 50, modalidadeFrete: '0', pesoBruto: 80.5, produto: 'GELADEIRA', ...detalheExtra } };
    sql(`insert into documentos_consultas(empresa_id, provedor, chave, status, dados) values (${empresa}, 'FORTES', '${chave}', 'OK', '${JSON.stringify(dados)}')`);
}
const consultar = (token, corpo) => chamar('POST', '/emissor/notas/consultas', { token, corpo: { consultar: true, novaTentativa: false, ...corpo } });
const resolver = (token, chave, atualizar = []) => chamar('POST', '/emissor/notas/participantes', { token, corpo: { chave, atualizar } });
const contar = (documento) => Number(sql(`select count(*) from participantes where empresa_id=${empresaId} and cnpj_cpf='${documento}'`));

sql(`update documentos_config set ativo=false where empresa_id=${empresaId}`);

console.log('Consulta das notas do CT-e');
const nota = chaveNfe(remetente, 1), semDados = chaveNfe(remetente, 2), segunda = chaveNfe(remetente, 3), antiga = chaveNfe(remetente, 4);
let r = await consultar(admin, { chaves: [nota] });
confere('sem integração, responde que não há integração e não cria fila', r.status === 200 && r.corpo?.integracaoAtiva === false
    && r.corpo.notas[0].status === 'NAO_CONSULTADA' && sql(`select count(*) from documentos_consultas where chave='${nota}'`) === '0', `${r.status} ${texto(r)}`);
r = await chamar('PUT', '/configuracaos/documentos-fiscais', { token: admin, corpo: { provedor: 'FORTES', ativo: true, credencial: 'credencial-de-teste',
    empresaDocumento: '12345678000190', permitirCobranca: false, chaveComoId: false } });
confere('integração de teste ativada', r.status < 300, `${r.status} ${texto(r)}`);
r = await consultar(admin, { chaves: ['123'] });
confere('chave inválida é recusada', r.status === 400, `${r.status} ${texto(r)}`);
r = await consultar(null, { chaves: [nota] });
confere('sem login não consulta', r.status === 401 || r.status === 403, `${r.status}`);
r = await resolver(admin, nota);
confere('participantes de nota ainda não lida são recusados', r.status === 400, `${r.status} ${texto(r)}`);

gravarNota(nota, parte(remetente, `Indústria ${exec}`));
r = await consultar(admin, { chaves: [nota] });
const lida = r.corpo?.notas?.[0];
confere('nota lida devolve valor, frete, peso, volumes e produto', lida?.status === 'OK' && lida.dados?.valor === 1050 && lida.dados.frete === 50
    && lida.dados.pesoBruto === 80.5 && lida.dados.volumes === 3 && lida.dados.produto === 'GELADEIRA' && lida.dados.remetente?.documento === remetente, texto(r));
r = await consultar(outra, { chaves: [nota] });
confere('a outra empresa não vê a nota', r.status === 200 && !r.corpo.notas[0].dados, texto(r));
sql(`insert into documentos_consultas(empresa_id, provedor, chave, status, dados) values (${empresaId}, 'FORTES', '${antiga}', 'OK', '{"chave":"${antiga}","numero":"1","serie":"1","emitente":"A","destinatario":"B","volumes":2}')`);
r = await consultar(admin, { chaves: [antiga, semDados] });
const estados = ['PENDENTE', 'PROCESSANDO', 'AGUARDANDO_ID'];
confere('nota nova e nota lida antes desta versão entram na fila', r.corpo?.notas?.every(n => estados.includes(n.status) && !n.dados), texto(r));
for (let i = 0; i < 25 && r.corpo?.notas?.some(n => n.status !== 'AGUARDANDO_ID'); i++) {
    await new Promise(f => setTimeout(f, 1000));
    r = await consultar(admin, { chaves: [antiga, semDados], consultar: false });
}
confere('nota que não pode ser baixada devolve a situação com a mensagem', r.corpo?.notas?.every(n => n.status === 'AGUARDANDO_ID' && n.mensagem), texto(r));

console.log('Participantes da nota');
r = await resolver(admin, nota);
let rem = r.corpo?.remetente, dest = r.corpo?.destinatario;
confere('remetente e destinatário são cadastrados com o endereço', r.status === 200 && rem?.cadastrado && dest?.cadastrado && rem.enderecoId && dest.enderecoId
    && rem.participante?.enderecos?.[0]?.codigoMunicipio === '2304400', `${r.status} ${texto(r)}`);
confere('o contribuinte vem da nota', rem?.participante?.papelTomador === 'CONTRIBUINTE_ICMS' && dest?.participante?.papelTomador === 'NAO_CONTRIBUINTE', texto(r));
r = await resolver(admin, nota);
confere('repetir não duplica participante nem endereço', r.corpo?.remetente?.enderecoId === rem?.enderecoId && !r.corpo.remetente.cadastrado
    && !r.corpo.remetente.enderecoCadastrado && r.corpo.remetente.diferencas.length === 0 && contar(remetente) === 1, texto(r));
gravarNota(segunda, parte(remetente, `Novo nome ${exec}`, { logradouro: 'Avenida Nova', numero: '500' }));
r = await resolver(admin, segunda);
confere('endereço novo é cadastrado e usado', r.corpo?.remetente?.enderecoCadastrado && r.corpo.remetente.enderecoId !== rem?.enderecoId, texto(r));
confere('a diferença é devolvida e o cadastro fica como estava', r.corpo?.remetente?.diferencas?.some(d => d.campo === 'nome' && d.nota === `Novo nome ${exec}`)
    && r.corpo.remetente.participante.nome === `Indústria ${exec}`, texto(r));
r = await resolver(admin, segunda, ['REMETENTE']);
confere('com a confirmação, o cadastro é atualizado', r.corpo?.remetente?.participante?.nome === `Novo nome ${exec}` && r.corpo.remetente.diferencas.length === 0
    && r.corpo.remetente.participante.enderecos.length === 2, texto(r));
const incompleta = chaveNfe(remetente, 5);
gravarNota(incompleta, parte(cnpj('43' + exec), `Sem endereço ${exec}`, { logradouro: null, bairro: null }));
r = await resolver(admin, incompleta);
confere('endereço incompleto vira aviso, sem erro', r.status === 200 && r.corpo?.remetente?.cadastrado && !r.corpo.remetente.enderecoId && r.corpo.remetente.aviso, `${r.status} ${texto(r)}`);
r = await resolver(outra, nota);
confere('a outra empresa não cadastra pela nota desta', r.status === 400, `${r.status}`);

sql(`update documentos_config set ativo=false where empresa_id=${empresaId}`);
console.log(`Resultado: ${ok} ok, ${falhas} falha(s)`);
process.exit(falhas ? 1 : 0);
