import fs from 'node:fs';
import path from 'node:path';

const [, , pastaSaida] = process.argv;
fs.mkdirSync(pastaSaida, { recursive: true });

const CNPJ_EMITENTE = '11222333000181';
const CNPJ_REMETENTE = '11444777000161';
const CNPJ_DESTINATARIO = '34028316000103';

function modulo11(digitos) {
  let soma = 0;
  let peso = 2;
  for (let i = digitos.length - 1; i >= 0; i--) {
    soma += Number(digitos[i]) * peso;
    peso = peso === 9 ? 2 : peso + 1;
  }
  const resto = soma % 11;
  return resto < 2 ? '0' : String(11 - resto);
}

function chave(cUF, aamm, cnpj, modelo, serie, numero, tpEmis, codigo) {
  const base = `${cUF}${aamm}${cnpj}${modelo}${String(serie).padStart(3, '0')}${String(numero).padStart(9, '0')}${tpEmis}${codigo}`;
  return base + modulo11(base);
}

const CHAVE_NFE = chave('23', '2612', CNPJ_REMETENTE, '55', 1, 1234, '1', '12345678');

function ibsCbsCompleto({ zeraCbs = false } = {}) {
  return `<gIBSCBS><vBC>1000.00</vBC><gIBSUF><pIBSUF>0.10</pIBSUF><vIBSUF>1.00</vIBSUF></gIBSUF>` +
    `<gIBSMun><pIBSMun>0.00</pIBSMun><vIBSMun>0.00</vIBSMun></gIBSMun>` +
    `<gCBS><pCBS>${zeraCbs ? '0.00' : '0.90'}</pCBS><vCBS>${zeraCbs ? '0.00' : '9.00'}</vCBS></gCBS><vIBS>1.00</vIBS></gIBSCBS>`;
}

function gTribSN({ ibs, cbs }) {
  return '<gTribSN>' +
    (ibs ? '<gIBSSN><pIBSSN>0.1000</pIBSSN><vIBSSN>1.00</vIBSSN></gIBSSN>' : '') +
    (cbs ? '<gCBSSN><pCBSSN>0.9000</pCBSSN><vCBSSN>9.00</vCBSSN></gCBSSN>' : '') +
    '</gTribSN>';
}

function grupoIBSCBS({ gIBSCBS = true, zeraCbs = false, sn = null } = {}) {
  return `<IBSCBS><CST>000</CST><cClassTrib>000001</cClassTrib>` +
    (gIBSCBS ? ibsCbsCompleto({ zeraCbs }) : '') +
    (sn ? gTribSN(sn) : '') +
    '</IBSCBS>';
}

function icms(crt) {
  if (crt === '1' || crt === '2' || crt === '4')
    return '<ICMS><ICMSSN><CST>90</CST><indSN>1</indSN></ICMSSN></ICMS>';
  return '<ICMS><ICMS00><CST>00</CST><vBC>1000.00</vBC><pICMS>12.00</pICMS><vICMS>120.00</vICMS></ICMS00></ICMS>';
}

function emitente(crt, regime) {
  return `<emit><CNPJ>${CNPJ_EMITENTE}</CNPJ><IE>061234560</IE><xNome>TRANSPORTADORA TESTE LTDA</xNome>` +
    `<enderEmit><xLgr>RUA A</xLgr><nro>100</nro><xBairro>CENTRO</xBairro><cMun>2304400</cMun><xMun>FORTALEZA</xMun>` +
    `<CEP>60000000</CEP><UF>CE</UF><fone>8532223333</fone></enderEmit>` +
    `<CRT>${crt}</CRT>` + (regime ? `<tpRegimeIBSCBS>${regime}</tpRegimeIBSCBS>` : '') + '</emit>';
}

function participante(tag, cnpj, nome, tagEnder) {
  return `<${tag}><CNPJ>${cnpj}</CNPJ><IE>ISENTO</IE><xNome>${nome}</xNome>` +
    `<${tagEnder}><xLgr>RUA B</xLgr><nro>200</nro><xBairro>CENTRO</xBairro><cMun>2304400</cMun><xMun>FORTALEZA</xMun>` +
    `<CEP>60000000</CEP><UF>CE</UF><cPais>1058</cPais><xPais>BRASIL</xPais></${tagEnder}></${tag}>`;
}

function ide({ simplificado, dhEmi, chaveCte, numero }) {
  const comum = `<cUF>23</cUF><cCT>${chaveCte.substring(35, 43)}</cCT><CFOP>5353</CFOP><natOp>PRESTACAO DE SERVICO DE TRANSPORTE</natOp>` +
    `<mod>57</mod><serie>1</serie><nCT>${numero}</nCT><dhEmi>${dhEmi}</dhEmi><tpImp>1</tpImp><tpEmis>1</tpEmis>` +
    `<cDV>${chaveCte[43]}</cDV><tpAmb>2</tpAmb><tpCTe>${simplificado ? '5' : '0'}</tpCTe><procEmi>0</procEmi><verProc>2.335</verProc>` +
    `<cMunEnv>2304400</cMunEnv><xMunEnv>FORTALEZA</xMunEnv><UFEnv>CE</UFEnv><modal>01</modal><tpServ>0</tpServ>`;
  if (simplificado)
    return `<ide>${comum}<UFIni>CE</UFIni><UFFim>CE</UFFim><retira>1</retira></ide>`;
  return `<ide>${comum}<cMunIni>2304400</cMunIni><xMunIni>FORTALEZA</xMunIni><UFIni>CE</UFIni>` +
    `<cMunFim>2304400</cMunFim><xMunFim>FORTALEZA</xMunFim><UFFim>CE</UFFim><retira>1</retira><indIEToma>9</indIEToma>` +
    `<toma03><toma>0</toma></toma03></ide>`;
}

const infCargaCom = (tpMed) => '<infCarga><vCarga>50000.00</vCarga><proPred>DIVERSOS</proPred>' +
  `<infQ><cUnid>01</cUnid><tpMed>${tpMed}</tpMed><qCarga>1000.0000</qCarga></infQ></infCarga>`;
const infCarga = infCargaCom('PESO BRUTO');
const infCargaSimp = infCargaCom('01');
const infNFeSimp = `<infNFe><chNFe>${CHAVE_NFE}</chNFe><dPrev>2026-12-20</dPrev></infNFe>`;
const infNFe = `<infNFe><chave>${CHAVE_NFE}</chave></infNFe>`;
const respTec = '<infRespTec><CNPJ>11222333000181</CNPJ><xContato>SUPORTE</xContato><email>suporte@teste.com.br</email><fone>8532223333</fone></infRespTec>';

function cteNormal({ nome, crt, regime, ibscbs, dhEmi = '2026-12-14T10:00:00-03:00', vTotDFe = '1000.00', numero }) {
  const aamm = dhEmi.substring(2, 4) + dhEmi.substring(5, 7);
  const chaveCte = chave('23', aamm, CNPJ_EMITENTE, '57', 1, numero, '1', String(10000000 + numero));
  const xml = `<?xml version="1.0" encoding="UTF-8"?><CTe xmlns="http://www.portalfiscal.inf.br/cte"><infCte versao="4.00" Id="CTe${chaveCte}">` +
    ide({ simplificado: false, dhEmi, chaveCte, numero }) +
    emitente(crt, regime) +
    participante('rem', CNPJ_REMETENTE, 'REMETENTE TESTE LTDA', 'enderReme') +
    participante('dest', CNPJ_DESTINATARIO, 'DESTINATARIO TESTE LTDA', 'enderDest') +
    '<vPrest><vTPrest>1000.00</vTPrest><vRec>1000.00</vRec><Comp><xNome>FRETE PESO</xNome><vComp>1000.00</vComp></Comp></vPrest>' +
    `<imp>${icms(crt)}${ibscbs ?? ''}<vTotDFe>${vTotDFe}</vTotDFe></imp>` +
    `<infCTeNorm>${infCarga}<infDoc>${infNFe}</infDoc><infModal versaoModal="4.00"><rodo><RNTRC>12345678</RNTRC></rodo></infModal></infCTeNorm>` +
    respTec + '</infCte></CTe>';
  fs.writeFileSync(path.join(pastaSaida, `${nome}.xml`), xml);
}

function cteSimplificado({ nome, crt, regime, ibscbs, totais, numero }) {
  const dhEmi = '2026-12-14T10:00:00-03:00';
  const chaveCte = chave('23', '2612', CNPJ_EMITENTE, '57', 1, numero, '1', String(10000000 + numero));
  const xml = `<?xml version="1.0" encoding="UTF-8"?><CTeSimp xmlns="http://www.portalfiscal.inf.br/cte"><infCte versao="4.00" Id="CTe${chaveCte}">` +
    ide({ simplificado: true, dhEmi, chaveCte, numero }) +
    emitente(crt, regime) +
    `<toma><toma>0</toma><indIEToma>9</indIEToma><CNPJ>${CNPJ_REMETENTE}</CNPJ><xNome>REMETENTE TESTE LTDA</xNome>` +
    '<enderToma><xLgr>RUA B</xLgr><nro>200</nro><xBairro>CENTRO</xBairro><cMun>2304400</cMun><xMun>FORTALEZA</xMun><CEP>60000000</CEP><UF>CE</UF></enderToma></toma>' +
    infCargaSimp +
    '<det nItem="001"><cMunIni>2304400</cMunIni><xMunIni>FORTALEZA</xMunIni><cMunFim>2304400</cMunFim><xMunFim>FORTALEZA</xMunFim>' +
    '<vPrest>1000.00</vPrest><vRec>1000.00</vRec><Comp><xNome>FRETE PESO</xNome><vComp>1000.00</vComp></Comp>' +
    `${ibscbs ?? ''}${infNFeSimp}</det>` +
    '<infModal versaoModal="4.00"><rodo><RNTRC>12345678</RNTRC></rodo></infModal>' +
    `<imp>${icms(crt)}</imp>` +
    `<total><vTPrest>1000.00</vTPrest><vTRec>1000.00</vTRec>${totais ?? ''}<vTotDFe>1000.00</vTotDFe></total>` +
    respTec + '</infCte></CTeSimp>';
  fs.writeFileSync(path.join(pastaSaida, `${nome}.xml`), xml);
}

function totaisIBSCBS({ zerado = false, sn = null } = {}) {
  const v = (valor) => (zerado ? '0.00' : valor);
  return `<IBSCBSTot><vBCIBSCBS>${v('1000.00')}</vBCIBSCBS>` +
    `<gIBS><gIBSUF><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSUF>${v('1.00')}</vIBSUF></gIBSUF>` +
    `<gIBSMun><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vIBSMun>0.00</vIBSMun></gIBSMun><vIBS>${v('1.00')}</vIBS></gIBS>` +
    `<gCBS><vDif>0.00</vDif><vDevTrib>0.00</vDevTrib><vCBS>${v('9.00')}</vCBS></gCBS>` +
    (sn ? `<gTribSN><vIBSSN>${sn.ibs ? '1.00' : '0.00'}</vIBSSN><vCBSSN>${sn.cbs ? '9.00' : '0.00'}</vCBSSN></gTribSN>` : '') +
    '</IBSCBSTot>';
}

cteNormal({ nome: 'cte-01-crt3-ibscbs', crt: '3', ibscbs: grupoIBSCBS(), numero: 1 });
cteNormal({ nome: 'cte-02-crt3-sem-ibscbs', crt: '3', numero: 2 });
cteNormal({ nome: 'cte-03-crt1-sem-regime', crt: '1', ibscbs: grupoIBSCBS({ gIBSCBS: false, sn: { ibs: true, cbs: true } }), numero: 3 });
cteNormal({ nome: 'cte-04-crt2-sem-regime', crt: '2', ibscbs: grupoIBSCBS({ zeraCbs: true, sn: { ibs: false, cbs: true } }), numero: 4 });
cteNormal({ nome: 'cte-05-crt3-regime2', crt: '3', regime: '2', ibscbs: grupoIBSCBS({ sn: { ibs: true, cbs: true } }), numero: 5 });
cteNormal({ nome: 'cte-06-crt3-regime3', crt: '3', regime: '3', ibscbs: grupoIBSCBS({ sn: { ibs: false, cbs: true } }), numero: 6 });
cteNormal({ nome: 'cte-07-crt3-regime4', crt: '3', regime: '4', ibscbs: grupoIBSCBS(), numero: 7 });
cteNormal({ nome: 'cte-08-crt1-regime1', crt: '1', regime: '1', ibscbs: grupoIBSCBS(), numero: 8 });
cteNormal({ nome: 'cte-09-crt4-mei', crt: '4', numero: 9 });
cteNormal({ nome: 'cte-10-crt3-2027', crt: '3', ibscbs: grupoIBSCBS(), dhEmi: '2027-01-10T10:00:00-03:00', vTotDFe: '1010.00', numero: 10 });

cteSimplificado({ nome: 'ctesimp-01-crt3', crt: '3', ibscbs: grupoIBSCBS(), totais: totaisIBSCBS(), numero: 11 });
cteSimplificado({ nome: 'ctesimp-02-crt1-sem-regime', crt: '1', ibscbs: grupoIBSCBS({ gIBSCBS: false, sn: { ibs: true, cbs: true } }),
  totais: totaisIBSCBS({ zerado: true, sn: { ibs: true, cbs: true } }), numero: 12 });
cteSimplificado({ nome: 'ctesimp-03-sem-ibscbs', crt: '3', numero: 13 });

console.log('Fixtures geradas em', pastaSaida);
