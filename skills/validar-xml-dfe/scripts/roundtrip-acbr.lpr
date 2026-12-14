program roundtripacbr;
{$mode objfpc}{$H+}

// Faz com cada XML o que o emissor Lazarus faz antes de assinar: carrega no ACBr (LoadFromString) e gera o XML de novo (GerarXML).
// O que o ACBr não lê some e o que ele completa aparece; compare a saída com a entrada usando comparar-xml.mjs.
// Uso: roundtrip-acbr <pasta_entrada> <pasta_saida> [gibscbs=sempre|somente|pelasregras]
//   gibscbs: valor de Configuracoes.Geral.GerargIBSCBSEgTribSN do CT-e (só existe no ACBr com a NT 2026.005; compile com -dACBR_GIBSCBS).

uses
  LazUTF8, Classes, SysUtils, ACBrCTe, ACBrMDFe, pcteConversaoCTe, ACBrDFe.Conversao;

var
  SR: TSearchRec;
  Entrada, Saida, Xml, OpcaoGIBSCBS: string;
  CTe: TACBrCTe;
  MDFe: TACBrMDFe;
  SL: TStringList;
  I, Ok, Erros: Integer;
begin
  if ParamCount < 2 then
  begin
    WriteLn('Uso: roundtrip-acbr <pasta_entrada> <pasta_saida> [gibscbs=sempre|somente|pelasregras]');
    Halt(2);
  end;
  Entrada := IncludeTrailingPathDelimiter(ParamStr(1));
  Saida := IncludeTrailingPathDelimiter(ParamStr(2));
  OpcaoGIBSCBS := '';
  for I := 3 to ParamCount do
    if Pos('gibscbs=', LowerCase(ParamStr(I))) = 1 then
      OpcaoGIBSCBS := LowerCase(Copy(ParamStr(I), 9, MaxInt));
  ForceDirectories(Saida);
  Ok := 0;
  Erros := 0;

  if FindFirst(Entrada + '*.xml', faAnyFile, SR) = 0 then
  repeat
    SL := TStringList.Create;
    try
      try
        SL.LoadFromFile(Entrada + SR.Name);
        if Pos('<MDFe', SL.Text) > 0 then
        begin
          MDFe := TACBrMDFe.Create(nil);
          try
            MDFe.Manifestos.LoadFromString(SL.Text);
            Xml := MDFe.Manifestos[0].GerarXML;
          finally
            MDFe.Free;
          end;
        end
        else
        begin
          CTe := TACBrCTe.Create(nil);
          try
            CTe.Configuracoes.Geral.VersaoDF := ve400;
            if Pos('<CTeSimp', SL.Text) > 0 then
              CTe.Configuracoes.Geral.ModeloDF := moCTeSimp
            else
              CTe.Configuracoes.Geral.ModeloDF := moCTe;
            {$IFDEF ACBR_GIBSCBS}
            if OpcaoGIBSCBS = 'sempre' then
              CTe.Configuracoes.Geral.GerargIBSCBSEgTribSN := fggSempre
            else if OpcaoGIBSCBS = 'somente' then
              CTe.Configuracoes.Geral.GerargIBSCBSEgTribSN := fggSomentegIBSCBS
            else if OpcaoGIBSCBS = 'pelasregras' then
              CTe.Configuracoes.Geral.GerargIBSCBSEgTribSN := fggPelasRegrasNT;
            {$ELSE}
            if OpcaoGIBSCBS <> '' then
              raise Exception.Create('gibscbs informado, mas o programa foi compilado sem -dACBR_GIBSCBS');
            {$ENDIF}
            CTe.Conhecimentos.LoadFromString(SL.Text);
            Xml := CTe.Conhecimentos[0].GerarXML;
          finally
            CTe.Free;
          end;
        end;
        SL.Text := Xml;
        SL.SaveToFile(Saida + SR.Name);
        WriteLn('OK   ', SR.Name);
        Inc(Ok);
      except
        on E: Exception do
        begin
          WriteLn('ERRO ', SR.Name, ': ', E.Message);
          Inc(Erros);
        end;
      end;
    finally
      SL.Free;
    end;
  until FindNext(SR) <> 0;
  FindClose(SR);

  WriteLn;
  WriteLn('Total: ', Ok + Erros, ' arquivo(s), ', Erros, ' com erro.');
  if Erros > 0 then
    Halt(1);
end.
