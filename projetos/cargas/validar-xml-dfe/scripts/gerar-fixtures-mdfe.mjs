import fs from 'node:fs';
import path from 'node:path';

const [, , pastaSaida] = process.argv;
fs.mkdirSync(pastaSaida, { recursive: true });

const CNPJ_EMITENTE = '11222333000181';
const CNPJ_CONTRATANTE = '11444777000161';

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

function chave(modelo, numero, codigo) {
  const base = `232612${CNPJ_EMITENTE}${modelo}001${String(numero).padStart(9, '0')}1${codigo}`;
  return base + modulo11(base);
}

function mdfe({ nome, numero, documentos, comPagamento }) {
  const chaveMdfe = chave('58', numero, String(20000000 + numero));
  const infPag = comPagamento
    ? `<infPag><xNome>CONTRATANTE TESTE LTDA</xNome><CNPJ>${CNPJ_CONTRATANTE}</CNPJ>` +
      '<Comp><tpComp>01</tpComp><vComp>1500.00</vComp></Comp><vContrato>1500.00</vContrato><indPag>0</indPag>' +
      '<infBanc><PIX>11222333000181</PIX></infBanc></infPag>'
    : '';
  const xml = `<?xml version="1.0" encoding="UTF-8"?><MDFe xmlns="http://www.portalfiscal.inf.br/mdfe"><infMDFe versao="3.00" Id="MDFe${chaveMdfe}">` +
    `<ide><cUF>23</cUF><tpAmb>2</tpAmb><tpEmit>1</tpEmit><mod>58</mod><serie>1</serie><nMDF>${numero}</nMDF>` +
    `<cMDF>${chaveMdfe.substring(35, 43)}</cMDF><cDV>${chaveMdfe[43]}</cDV><modal>1</modal><dhEmi>2026-12-14T10:00:00-03:00</dhEmi>` +
    '<tpEmis>1</tpEmis><procEmi>0</procEmi><verProc>2.335</verProc><UFIni>CE</UFIni><UFFim>PE</UFFim>' +
    '<infMunCarrega><cMunCarrega>2304400</cMunCarrega><xMunCarrega>FORTALEZA</xMunCarrega></infMunCarrega>' +
    '<infPercurso><UFPer>PB</UFPer></infPercurso></ide>' +
    `<emit><CNPJ>${CNPJ_EMITENTE}</CNPJ><IE>061234560</IE><xNome>TRANSPORTADORA TESTE LTDA</xNome>` +
    '<enderEmit><xLgr>RUA A</xLgr><nro>100</nro><xBairro>CENTRO</xBairro><cMun>2304400</cMun><xMun>FORTALEZA</xMun>' +
    '<CEP>60000000</CEP><UF>CE</UF><fone>8532223333</fone></enderEmit></emit>' +
    '<infModal versaoModal="3.00"><rodo><infANTT><RNTRC>12345678</RNTRC>' +
    `<infCIOT><CIOT>123456789012</CIOT><CNPJ>${CNPJ_EMITENTE}</CNPJ></infCIOT>` +
    `<infContratante><CNPJ>${CNPJ_CONTRATANTE}</CNPJ></infContratante>${infPag}</infANTT>` +
    '<veicTracao><cInt>001</cInt><placa>ABC1D23</placa><tara>8000</tara><capKG>30000</capKG><capM3>90</capM3>' +
    '<condutor><xNome>MOTORISTA TESTE</xNome><CPF>52998224725</CPF></condutor><tpRod>03</tpRod><tpCar>02</tpCar><UF>CE</UF></veicTracao>' +
    '</rodo></infModal>' +
    `<infDoc><infMunDescarga><cMunDescarga>2611606</cMunDescarga><xMunDescarga>RECIFE</xMunDescarga>${documentos}</infMunDescarga></infDoc>` +
    `<seg><infResp><respSeg>1</respSeg><CNPJ>${CNPJ_EMITENTE}</CNPJ></infResp><infSeg><xSeg>SEGURADORA TESTE</xSeg><CNPJ>${CNPJ_CONTRATANTE}</CNPJ></infSeg>` +
    '<nApol>1234567890</nApol><nAver>00000000000000000000000000000000000001</nAver></seg>' +
    '<prodPred><tpCarga>05</tpCarga><xProd>CARGA GERAL</xProd></prodPred>' +
    '<tot><qCTe>1</qCTe><vCarga>50000.00</vCarga><cUnid>01</cUnid><qCarga>1000.0000</qCarga></tot>' +
    '<infRespTec><CNPJ>11222333000181</CNPJ><xContato>SUPORTE</xContato><email>suporte@teste.com.br</email><fone>8532223333</fone></infRespTec>' +
    '</infMDFe></MDFe>';
  fs.writeFileSync(path.join(pastaSaida, `${nome}.xml`), xml);
}

const chaveCte = chave('57', 1, '10000001');
mdfe({ nome: 'mdfe-01-cte', numero: 1, documentos: `<infCTe><chCTe>${chaveCte}</chCTe></infCTe>`, comPagamento: false });
mdfe({ nome: 'mdfe-02-cte-com-pagamento', numero: 2, documentos: `<infCTe><chCTe>${chaveCte}</chCTe></infCTe>`, comPagamento: true });

console.log('Fixtures do MDF-e geradas em', pastaSaida);
