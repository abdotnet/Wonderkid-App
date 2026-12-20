using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

public record Installation(Guid InstallationId, string? Platform, string? AppVersion)
{
    public bool IsValid => InstallationId != Guid.Empty
        && Platform is { Length: > 0 and <= 20 } && AppVersion is { Length: > 0 and <= 20 };
}

/// <summary>Device tokens: issue, check and renew.</summary>
public static class Devices
{
    public static readonly TimeSpan RenewAfter = TimeSpan.FromDays(30);
    public static readonly TimeSpan ExpireAfter = TimeSpan.FromDays(180);

    /// <summary>One row per account and installation; signing in again replaces its token.</summary>
    public static async Task<string> Enrol(AppDb db, Guid accountId, Installation installation, DateTime now)
    {
        var device = await db.Devices.SingleOrDefaultAsync(
            d => d.AccountId == accountId && d.InstallationId == installation.InstallationId);
        if (device is null)
        {
            device = new Device
            {
                AccountId = accountId, InstallationId = installation.InstallationId,
                TokenHash = "", Platform = "", AppVersion = "", RegisteredAt = now,
            };
            db.Devices.Add(device);
        }
        var token = Secrets.NewToken();
        device.TokenHash = Secrets.Sha256(token);
        device.PreviousTokenHash = null;
        device.TokenIssuedAt = device.LastSeenAt = now;
        device.Platform = installation.Platform!;
        device.AppVersion = installation.AppVersion!;
        await db.SaveChangesAsync();
        return token;
    }

    /// <summary>Returns the calling device and marks it seen, or null if its token is not valid.</summary>
    public static async Task<Device?> Authenticate(HttpRequest http, AppDb db, DateTime now)
    {
        var header = http.Headers.Authorization.ToString();
        if (!header.StartsWith("Bearer ", StringComparison.Ordinal)) return null;
        var hash = Secrets.Sha256(header["Bearer ".Length..]);
        var device = await db.Devices.SingleOrDefaultAsync(
            d => d.TokenHash == hash || d.PreviousTokenHash == hash);
        if (device is null || now - device.TokenIssuedAt > ExpireAfter) return null;
        // Using the new token proves it arrived, so the old one can go.
        if (device.TokenHash == hash) device.PreviousTokenHash = null;
        device.LastSeenAt = now;
        return device;
    }

    /// <summary>
    /// Replaces an ageing token. The one the caller used stays valid until the new one is used,
    /// so a lost response cannot lock a computer out.
    /// </summary>
    public static string? Renew(HttpRequest http, Device device, DateTime now)
    {
        var used = Secrets.Sha256(http.Headers.Authorization.ToString()["Bearer ".Length..]);
        var replyWasLost = used == device.PreviousTokenHash;
        if (!replyWasLost && now - device.TokenIssuedAt < RenewAfter) return null;
        var token = Secrets.NewToken();
        device.PreviousTokenHash = used;
        device.TokenHash = Secrets.Sha256(token);
        device.TokenIssuedAt = now;
        return token;
    }
}
