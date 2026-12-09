string projeto = Environment.GetEnvironmentVariable("ENSAIO_PROJETO") ?? "";
if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("FIRESTORE_EMULATOR_HOST")) || !projeto.StartsWith("demo-", StringComparison.Ordinal))
{
    Console.WriteLine("RECUSADO: só no emulador (FIRESTORE_EMULATOR_HOST) com projeto demo-…");
    return 2;
}

string pasta = args[0];
string saida = args[1];
Directory.CreateDirectory(saida);
ArmazenamentoFirestore firestore = new(projeto);
string[] arquivos = Directory.GetFiles(pasta, "*.json");
await Parallel.ForEachAsync(arquivos, new ParallelOptions { MaxDegreeOfParallelism = 16 }, async (arquivo, _) =>
    firestore.Gravar(Path.GetFileNameWithoutExtension(arquivo), await File.ReadAllTextAsync(arquivo)));

int lidos = 0;
foreach (string arquivo in arquivos)
{
    string nome = Path.GetFileNameWithoutExtension(arquivo);
    string? lido = firestore.Ler(nome);
    if (lido is null)
    {
        Console.WriteLine($"NAO LIDO {nome}");
        continue;
    }

    File.WriteAllText(Path.Combine(saida, nome + ".json"), lido);
    lidos++;
}

Console.WriteLine($"semeados {arquivos.Length}; lidos de volta pela versão de produção {lidos}; no espaço antigo {firestore.Listar().Count}");
return lidos == arquivos.Length ? 0 : 1;
