using System.Text.Json;
using System.Text.Json.Nodes;
using System.Text.RegularExpressions;

string projeto = Environment.GetEnvironmentVariable("ENSAIO_PROJETO") ?? "";
if (string.IsNullOrEmpty(Environment.GetEnvironmentVariable("FIRESTORE_EMULATOR_HOST")) || !projeto.StartsWith("demo-", StringComparison.Ordinal))
{
    Console.WriteLine("RECUSADO: só no emulador (FIRESTORE_EMULATOR_HOST) com projeto demo-…");
    return 2;
}

string referencia = args[0];
string colecaoOrigem = args[1];
string colecaoDestino = args[2];
string prefixo = args[3];
HashSet<string> ignorar = args.Length > 4 ? args[4].Split(',', StringSplitOptions.RemoveEmptyEntries).ToHashSet() : [];
FirestoreDb banco = ArmazenamentoFirestore.CriarBanco(projeto);
ArmazenamentoFirestore origem = new(banco, projeto, colecaoOrigem);
ArmazenamentoFirestore destino = new(banco, projeto, colecaoDestino);
HashSet<string> noDestino = destino.Listar().ToHashSet();
List<string> naOrigem = origem.Listar().ToList();
string pastaDiferencas = Path.Combine(referencia, "..", "diferencas");

bool EhCopiaDe(string copia, string nome) =>
    copia == prefixo + nome || (copia.StartsWith($"{prefixo}{nome}.", StringComparison.Ordinal) && Regex.IsMatch(copia[(prefixo.Length + nome.Length + 1)..], @"^\d+$"));

int iguais = 0, convertidos = 0, faltando = 0, diferentes = 0, semCopia = 0;
string[] arquivos = Directory.GetFiles(referencia, "*.json");
foreach (string arquivo in arquivos)
{
    string nome = Path.GetFileNameWithoutExtension(arquivo);
    if (ignorar.Contains(nome))
        continue;

    string esperado = File.ReadAllText(arquivo);
    if (!noDestino.Contains(nome))
    {
        faltando++;
        Console.WriteLine($"FALTANDO no destino: {nome}");
        continue;
    }

    string? atual = destino.Ler(nome);
    if (!Iguais(esperado, atual))
    {
        if (noDestino.Where(copia => EhCopiaDe(copia, nome)).Any(copia => Iguais(esperado, destino.Ler(copia))))
        {
            convertidos++;
            Console.WriteLine($"CONVERTIDO por passo novo, original numa cópia no destino: {nome}");
        }
        else
        {
            diferentes++;
            Directory.CreateDirectory(pastaDiferencas);
            File.WriteAllText(Path.Combine(pastaDiferencas, nome + ".json"), atual ?? "");
            Console.WriteLine($"DIFERENTE: {nome} (destino salvo em {pastaDiferencas})");
            continue;
        }
    }
    else
    {
        iguais++;
    }

    if (!naOrigem.Where(copia => EhCopiaDe(copia, nome)).Any(copia => Iguais(esperado, origem.Ler(copia))))
    {
        semCopia++;
        Console.WriteLine($"SEM CÓPIA ÍNTEGRA na origem: {nome}");
    }
}

foreach (string extra in noDestino.Where(nome => !File.Exists(Path.Combine(referencia, nome + ".json"))))
    Console.WriteLine($"SÓ NO DESTINO (criado pela migração): {extra}");

int restantes = naOrigem.Count(nome => !nome.StartsWith(prefixo, StringComparison.Ordinal) && !ignorar.Contains(nome));
Console.WriteLine($"referência {arquivos.Length}; iguais {iguais}; convertidos com cópia {convertidos}; faltando {faltando}; diferentes {diferentes}; sem cópia íntegra {semCopia}; originais ainda na origem {restantes}; documentos no destino {noDestino.Count}");
return faltando + diferentes + semCopia == 0 ? 0 : 1;

static bool Iguais(string? a, string? b)
{
    if (a is null || b is null)
        return a is null && b is null;

    try
    {
        return NosIguais(JsonNode.Parse(a), JsonNode.Parse(b));
    }
    catch (JsonException)
    {
        return a == b;
    }
}

static bool NosIguais(JsonNode? a, JsonNode? b) => a switch
{
    null => b is null,
    JsonObject objeto => b is JsonObject outro && objeto.Count == outro.Count && objeto.All(par => outro.TryGetPropertyValue(par.Key, out JsonNode? valor) && NosIguais(par.Value, valor)),
    JsonArray lista => b is JsonArray outra && lista.Count == outra.Count && lista.Select((item, indice) => NosIguais(item, outra[indice])).All(igual => igual),
    _ => b is JsonValue valor && ValoresIguais(a.AsValue(), valor)
};

static bool ValoresIguais(JsonValue a, JsonValue b)
{
    JsonElement x = JsonSerializer.SerializeToElement(a);
    JsonElement y = JsonSerializer.SerializeToElement(b);
    if (x.ValueKind == JsonValueKind.Number && y.ValueKind == JsonValueKind.Number)
        return x.TryGetDecimal(out decimal m) && y.TryGetDecimal(out decimal n) ? m == n : x.GetDouble().Equals(y.GetDouble());

    return x.ValueKind == y.ValueKind && (x.ValueKind == JsonValueKind.String ? x.GetString() == y.GetString() : x.GetRawText() == y.GetRawText());
}
