using System.Net;
using System.Net.Mail;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

public record RegisterRequest(
    Guid AccountId, string? Name, string? Email, string? PasswordHash, Installation? Installation);
public record LinkRequest(string? Email, string? Password, Installation? Installation);
public record ResetRequest(string? Email);
public record DeviceLink(string DeviceToken, string PasswordHash);
public record Me(string PasswordHash, string? NewToken, List<string> UnavailableGames);

public static class Endpoints
{
    public const string Throttle = "sensitive";
    private static readonly TimeSpan ResetLifetime = TimeSpan.FromMinutes(30);
    // Verified against when an email is unknown, so both cases take the same time.
    private static readonly string DecoyHash = Passwords.Hash(Guid.NewGuid().ToString());

    public static void MapAccountEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/accounts/register", Register).RequireRateLimiting(Throttle);
        app.MapPost("/api/accounts/link", Link).RequireRateLimiting(Throttle);
        app.MapGet("/api/accounts/me", Heartbeat);
        app.MapDelete("/api/accounts/me", DeleteAccount).RequireRateLimiting(Throttle);
        app.MapPost("/api/password-reset/request", RequestReset).RequireRateLimiting(Throttle);
        app.MapGet("/reset-password", ResetPage);
        app.MapPost("/reset-password", ConfirmReset).RequireRateLimiting(Throttle).DisableAntiforgery();
    }

    private static async Task<IResult> Register(RegisterRequest request, AppDb db, TimeProvider time)
    {
        var name = request.Name?.Trim() ?? "";
        var email = Normalise(request.Email);
        if (request.AccountId == Guid.Empty || name.Length is 0 or > 100 || !IsEmail(email)
            || !Passwords.IsAcceptable(request.PasswordHash) || request.Installation is not { IsValid: true })
            return Results.BadRequest();

        var existing = await db.Accounts.SingleOrDefaultAsync(a => a.Email == email || a.Id == request.AccountId);
        if (existing is null)
        {
            existing = new Account
            {
                Id = request.AccountId, Name = name, Email = email,
                PasswordHash = request.PasswordHash!, CreatedAt = Now(time),
            };
            db.Accounts.Add(existing);
        }
        // A retry after a lost response must succeed; anyone else gets a conflict.
        else if (existing.Id != request.AccountId || existing.Email != email
                 || existing.PasswordHash != request.PasswordHash)
        {
            return Results.Conflict();
        }

        try
        {
            return await AddDevice(db, existing, request.Installation, time);
        }
        catch (DbUpdateException)
        {
            return Results.Conflict();
        }
    }

    private static async Task<IResult> Link(LinkRequest request, AppDb db, TimeProvider time)
    {
        var email = Normalise(request.Email);
        var password = request.Password ?? "";
        if (password.Length > 128) return Results.Unauthorized();
        if (request.Installation is not { IsValid: true }) return Results.BadRequest();
        var account = await db.Accounts.SingleOrDefaultAsync(a => a.Email == email);
        var valid = Passwords.Verify(password, account?.PasswordHash ?? DecoyHash);
        return account is not null && valid
            ? await AddDevice(db, account, request.Installation, time)
            : Results.Unauthorized();
    }

    private static async Task<IResult> Heartbeat(HttpRequest http, AppDb db, TimeProvider time)
    {
        var device = await Devices.Authenticate(http, db, Now(time));
        if (device is null) return Results.Unauthorized();
        var newToken = Devices.Renew(http, device, Now(time));
        await db.SaveChangesAsync();
        var account = await db.Accounts.SingleAsync(a => a.Id == device.AccountId);
        var off = await db.GameSettings.Where(g => !g.Enabled).Select(g => g.GameId).ToListAsync();
        return Results.Ok(new Me(account.PasswordHash, newToken, off));
    }

    /// <summary>Removes the account; devices, profiles, events and reset links go with it.</summary>
    private static async Task<IResult> DeleteAccount(HttpRequest http, AppDb db, TimeProvider time)
    {
        var device = await Devices.Authenticate(http, db, Now(time));
        if (device is null) return Results.Unauthorized();
        await db.Accounts.Where(a => a.Id == device.AccountId).ExecuteDeleteAsync();
        return Results.NoContent();
    }

    private static async Task<IResult> RequestReset(
        ResetRequest request, AppDb db, TimeProvider time, IResetEmailSender sender,
        IConfiguration config, ILogger<PasswordReset> logger)
    {
        var email = Normalise(request.Email);
        var account = await db.Accounts.SingleOrDefaultAsync(a => a.Email == email);
        if (account is not null)
        {
            var token = Secrets.NewToken();
            await db.PasswordResets.Where(r => r.AccountId == account.Id).ExecuteDeleteAsync();
            db.PasswordResets.Add(new PasswordReset
            {
                AccountId = account.Id, TokenHash = Secrets.Sha256(token), ExpiresAt = Now(time) + ResetLifetime,
            });
            await db.SaveChangesAsync();
            // Built from configuration, never from the request's Host header.
            var link = $"{config["PublicUrl"]!.TrimEnd('/')}/reset-password?token={token}";
            try
            {
                await sender.SendAsync(account.Email, link);
            }
            catch (SmtpException e)
            {
                logger.LogError(e, "Could not send a password reset email");
            }
        }
        // The same answer either way, so this cannot be used to discover accounts.
        return Results.Accepted();
    }

    private static IResult ResetPage(string? token, HttpResponse response) => Page(response, $"""
        <form method="post" action="/reset-password">
          <input type="hidden" name="token" value="{WebUtility.HtmlEncode(token)}">
          <label>New password (8 to 128 characters)<br>
            <input type="password" name="password" minlength="8" maxlength="128" required autocomplete="new-password">
          </label>
          <p><button>Set new password</button></p>
        </form>
        """);

    private static async Task<IResult> ConfirmReset(
        [FromForm] string token, [FromForm] string password, AppDb db, TimeProvider time, HttpResponse response)
    {
        if (password.Length is < 8 or > 128)
            return Page(response, "<p>Use a password of 8 to 128 characters.</p>", 400);

        var hash = Secrets.Sha256(token);
        var now = Now(time);
        var reset = await db.PasswordResets.AsNoTracking()
            .SingleOrDefaultAsync(r => r.TokenHash == hash && r.ExpiresAt > now);
        // Deleting first makes the link single use even if it is submitted twice at once.
        if (reset is null || await db.PasswordResets.Where(r => r.Id == reset.Id).ExecuteDeleteAsync() == 0)
            return Page(response, "<p>This link has expired or was already used. Ask for a new one in the app.</p>", 400);

        var account = await db.Accounts.SingleAsync(a => a.Id == reset.AccountId);
        account.PasswordHash = Passwords.Hash(password);
        await db.SaveChangesAsync();
        return Page(response, "<p>Password changed. You can now sign in to the app with it.</p>");
    }

    private static IResult Page(HttpResponse response, string body, int status = 200)
    {
        response.Headers["Referrer-Policy"] = "no-referrer";
        response.Headers.CacheControl = "no-store";
        response.Headers.ContentSecurityPolicy = "default-src 'none'; style-src 'unsafe-inline'; form-action 'self'; frame-ancestors 'none'";
        var html = $"""
            <!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width">
            <title>Reset password</title><body style="font-family:sans-serif;max-width:24rem;margin:3rem auto;padding:0 1rem">
            <h1>Reset your password</h1>{body}
            """;
        return Results.Content(html, "text/html; charset=utf-8", statusCode: status);
    }

    private static async Task<IResult> AddDevice(
        AppDb db, Account account, Installation installation, TimeProvider time)
    {
        // Saves the new account too, if there is one.
        var token = await Devices.Enrol(db, account.Id, installation, Now(time));
        return Results.Ok(new DeviceLink(token, account.PasswordHash));
    }

    private static DateTime Now(TimeProvider time) => time.GetUtcNow().UtcDateTime;
    private static string Normalise(string? email) => (email ?? "").Trim().ToLowerInvariant();
    private static bool IsEmail(string email) =>
        email.Length <= 254 && MailAddress.TryCreate(email, out var parsed) && parsed.Address == email
        && parsed.Host.Contains('.');
}
