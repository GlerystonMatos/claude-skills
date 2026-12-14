---
name: analisar-nt-sefaz
description: Analisa notas técnicas (NT) da SEFAZ/ENCAT de documentos fiscais eletrônicos (CT-e, CT-e OS, CT-e Simplificado, MDF-e, NF-e e notas conjuntas de DF-e) contra um projeto que monta e emite esses documentos — extrai do PDF as versões e datas de implantação, os campos novos do leiaute, as regras de validação (cStat) e os eventos, confere item a item nos schemas, no ACBr usado pelo emissor e no código do projeto (DTO, montador de XML, validação), classifica cada item (feito, falta no projeto, falta no ACBr, vigência futura, não se aplica), pergunta as decisões uma por vez e salva um relatório objetivo para quem integra com a API. Usa a configuração do projeto no repositório claude-skills (projetos/<repo>/analisar-nt-sefaz.md). Use quando o usuário enviar uma NT, uma pasta de NTs, ou pedir "veja o que a NT exige", "verifique se ficou algo pendente das NTs" ou "o que muda para os integradores".
argument-hint: "<PDF ou pasta de NTs>"
---

# Analisar NT da SEFAZ

## 0. Configuração

Na raiz do projeto, rode `node "$(git -C "<pasta desta skill>" rev-parse --show-toplevel)/scripts/configuracao.mjs" analisar-nt-sefaz`.
A configuração traz os documentos e modais que o projeto emite, os repositórios envolvidos, onde ficam os schemas, as fontes e o
change-log do ACBr, onde procurar no código e onde salvar o relatório. Sem configuração, descubra pelo `CLAUDE.md` do projeto e, ao final,
proponha gravar `projetos/<repositorio>/analisar-nt-sefaz.md` (só com aprovação).

## 1. Extrair

- Texto de cada PDF com `pdftotext -enc UTF-8 -layout <pdf> <txt>` no scratchpad (sem `pdftotext`, leia o PDF por páginas). Tabelas
  saem embaralhadas: confira campo, pai, ocorrência e tamanho na tabela original antes de concluir.
- Por NT: número, versão e **datas de homologação e produção** (o histórico de versões pode adiar ou revogar o que a versão anterior
  dizia), documentos a que se aplica, e a lista de itens:
  - **Leiaute**: campo ou grupo novo, alterado ou removido (`#`, campo, pai, ocorrência, tipo/tamanho);
  - **Regras de validação**: cStat, condição e se é obrigatória ou facultativa;
  - **Eventos**: código, autor e onde é autorizado;
  - **Vedações**: o que deixa de ser aceito (forma de emissão, indicador, evento).

## 2. Cruzar

Para cada item, procure (grep pelo nome da tag, sem diferenciar maiúsculas):
1. Nos **schemas** que o emissor usa e nos do teste do projeto: o leiaute já tem a tag?
2. No **ACBr** do emissor: o change-log cita a NT? O leitor e o escritor de XML conhecem a tag? Se o emissor regenera o XML pelo
   ACBr, tag que o ACBr não lê some sem erro. Opções novas de configuração do ACBr (e o padrão delas) também entram.
3. No **projeto**: DTO, entidade, montador de XML e validações. Valores aceitos (regex, faixas) que a NT amplia ou restringe também
   contam (ex.: CNPJ alfanumérico, forma de emissão nova ou extinta).

Classifique: **feito**, **falta no projeto** (o ACBr já suporta), **falta no ACBr** (atualizar antes), **vigência futura** (diga a
data), **não se aplica** (documento ou modal que o projeto não emite). Vedação já em produção que o projeto ainda aceita vem primeiro:
é rejeição certa.

## 3. Decidir

Mostre a tabela NT × item × situação × onde mexer e pergunte as decisões uma por vez, com recomendação e sem quebrar o que já
funciona: campo novo é opcional no contrato, regra nova só barra o que a SEFAZ já rejeitaria, e o que fica para depois é anotado.

## 4. Relatório

Salve em `<projetos>` (ou na pasta da configuração) um Markdown objetivo para os integradores da API: o que muda no contrato
(campos novos, valores aceitos, validações novas com a mensagem), o que deixa de ser aceito e desde quando, o que fica pendente e
as datas. Sem detalhes internos de implementação; sem segredos (URLs, chaves, certificados). Ao final, diga o caminho do arquivo.
