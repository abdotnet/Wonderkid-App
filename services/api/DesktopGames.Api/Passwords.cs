using System.Security.Cryptography;
using System.Text;
using System.Text.RegularExpressions;
using Konscious.Security.Cryptography;

namespace DesktopGames.Api;

/// <summary>Argon2id in the PHC string format written by the desktop app's Rust core.</summary>
public static partial class Passwords
{
    // The same parameters as the Rust argon2 crate's defaults.
    private const int MemoryKb = 19456, Iterations = 2, Parallelism = 1;

    [GeneratedRegex(@"^\$argon2id\$v=19\$m=(\d{1,6}),t=(\d),p=(\d)\$([A-Za-z0-9+/]{11,64})\$([A-Za-z0-9+/]{43,86})$")]
    private static partial Regex Phc();

    public static string Hash(string password, byte[]? salt = null)
    {
        salt ??= RandomNumberGenerator.GetBytes(16);
        var hash = Derive(password, salt, MemoryKb, Iterations, Parallelism, 32);
        return $"$argon2id$v=19$m={MemoryKb},t={Iterations},p={Parallelism}${Encode(salt)}${Encode(hash)}";
    }

    /// <summary>Bounds the cost, because devices upload hashes that the server later evaluates.</summary>
    public static bool IsAcceptable(string? phc) => TryParse(phc, out _);

    public static bool Verify(string password, string phc)
    {
        if (!TryParse(phc, out var p)) return false;
        var actual = Derive(password, p.Salt, p.Memory, p.Iterations, p.Parallelism, p.Hash.Length);
        return CryptographicOperations.FixedTimeEquals(actual, p.Hash);
    }

    private static bool TryParse(string? phc, out (int Memory, int Iterations, int Parallelism, byte[] Salt, byte[] Hash) parsed)
    {
        parsed = default;
        var match = Phc().Match(phc ?? "");
        if (!match.Success) return false;
        int Number(int group) => int.Parse(match.Groups[group].Value);
        var (memory, iterations, parallelism) = (Number(1), Number(2), Number(3));
        if (memory is < 19456 or > 65536 || iterations is < 1 or > 4 || parallelism is < 1 or > 4) return false;
        if (Decode(match.Groups[4].Value) is not { } salt || Decode(match.Groups[5].Value) is not { } hash) return false;
        parsed = (memory, iterations, parallelism, salt, hash);
        return true;
    }

    private static byte[] Derive(string password, byte[] salt, int memory, int iterations, int parallelism, int length)
    {
        using var argon = new Argon2id(Encoding.UTF8.GetBytes(password))
        {
            Salt = salt, MemorySize = memory, Iterations = iterations, DegreeOfParallelism = parallelism,
        };
        return argon.GetBytes(length);
    }

    private static string Encode(byte[] bytes) => Convert.ToBase64String(bytes).TrimEnd('=');

    private static byte[]? Decode(string value)
    {
        var buffer = new byte[value.Length];
        var padded = value.PadRight((value.Length + 3) / 4 * 4, '=');
        return Convert.TryFromBase64String(padded, buffer, out var written) ? buffer[..written] : null;
    }
}
