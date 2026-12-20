using System.Net.Mail;
using System.Text;
using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

public record LoginRequest(string? Email, string? Password);
public record AdminIdentity(string Email, string Role);
public record InstallationRow(
    Guid InstallationId, Guid AccountId, string Platform, string AppVersion,
    DateTime RegisteredAt, DateTime LastSeenAt, DateTime? LastSyncAt, string Status);
public record GameRow(string GameId, bool Enabled);
public record NewAdmin(string? Email, string? Password, string? Role);
public record AdminRow(Guid Id, string Email, string Role, bool Disabled);
public record ReportRow(Guid Id, DateTime CreatedAt);

/// <summary>
/// The administration API behind /admin. Signed-in administrators only, with an HttpOnly,
/// same-site cookie. It returns no parent names or emails and nothing that identifies a child.
/// </summary>
public static class Admin
{
    public const string Cookie = "admin-session";
    private static readonly TimeSpan SessionLength = TimeSpan.FromHours(8);
    private static readonly string Decoy = Passwords.Hash(Guid.NewGuid().ToString());

    /// <summary>Must match the ids in apps/desktop/src/games/registry.ts.</summary>
    public static readonly string[] Games =
    [
        "number-quest", "math-master", "algebra-adventure", "word-builder", "phonics-fun", "story-detective",
        "science-explorer", "animal-kingdom", "space-mission", "memory-challenge", "logic-master",
        "maze-adventure", "code-robot", "debugging-detective", "pattern-genius", "world-explorer",
        "quiz-champion", "creative-studio",
    ];

    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/admin/login", Login).RequireRateLimiting(Endpoints.Throttle);

        var any = app.MapGroup("/api/admin").AddEndpointFilter(Require(Roles.Viewer));
        any.MapPost("/logout", Logout);
        any.MapGet("/me", (HttpContext http) => Current(http));
        any.MapGet("/dashboard", (AppDb db, TimeProvider time) => Metrics.Build(db, Now(time)));
        any.MapGet("/installations", async (AppDb db, TimeProvider time, int? page, bool? stale) =>
            await Installations(db, Now(time), stale == true)
                .Skip(Math.Clamp(page ?? 0, 0, 100_000) * 100).Take(100).ToListAsync());
        any.MapGet("/export/metrics.csv", async (HttpContext http, AppDb db, TimeProvider time) =>
        {
            await Audit(db, time, Current(http).Email, "export", "metrics");
            return Download(Metrics.Csv(await Metrics.Build(db, Now(time))), "metrics.csv");
        });
        any.MapGet("/export/installations.csv", async (HttpContext http, AppDb db, TimeProvider time) =>
        {
            await Audit(db, time, Current(http).Email, "export", "installations");
            var csv = new StringBuilder(
                "installation,account,platform,version,registered,last_seen,last_sync,status\r\n");
            foreach (var r in await Installations(db, Now(time), false).ToListAsync())
                csv.AppendJoin(',', new[]
                {
                    r.InstallationId.ToString(), r.AccountId.ToString(), r.Platform, r.AppVersion,
                    r.RegisteredAt.ToString("u"), r.LastSeenAt.ToString("u"), r.LastSyncAt?.ToString("u") ?? "", r.Status,
                }.Select(Metrics.Cell)).Append("\r\n");
            return Download(csv.ToString(), "installations.csv");
        });
        any.MapGet("/games", async (AppDb db) =>
        {
            var off = await db.GameSettings.Where(g => !g.Enabled).Select(g => g.GameId).ToListAsync();
            return Games.Select(id => new GameRow(id, !off.Contains(id)));
        });
        any.MapGet("/reports", (AppDb db) => db.Reports.OrderByDescending(r => r.CreatedAt).Take(52)
            .Select(r => new ReportRow(r.Id, r.CreatedAt)).ToListAsync());
        any.MapGet("/reports/{id:guid}", async (Guid id, AppDb db) =>
            await db.Reports.FindAsync(id) is { } report
                ? Download(report.Csv, $"report-{report.CreatedAt:yyyy-MM-dd}.csv")
                : Results.NotFound());

        var manage = app.MapGroup("/api/admin").AddEndpointFilter(Require(Roles.Manager));
        manage.MapPut("/games", async (GameRow game, HttpContext http, AppDb db, TimeProvider time) =>
        {
            if (!Games.Contains(game.GameId)) return Results.BadRequest();
            var setting = await db.GameSettings.FindAsync(game.GameId);
            if (setting is null) db.GameSettings.Add(setting = new GameSetting { GameId = game.GameId });
            setting.Enabled = game.Enabled;
            await Audit(db, time, Current(http).Email, game.Enabled ? "game on" : "game off", game.GameId);
            return Results.NoContent();
        });
        manage.MapGet("/audit", (AppDb db) => db.Audit.OrderByDescending(a => a.Id).Take(200).ToListAsync());
        manage.MapGet("/users", (AppDb db) => db.AdminUsers.OrderBy(u => u.Email)
            .Select(u => new AdminRow(u.Id, u.Email, u.Role, u.Disabled)).ToListAsync());
        manage.MapPost("/users", async (NewAdmin request, HttpContext http, AppDb db, TimeProvider time) =>
        {
            var email = Normalise(request.Email);
            if (!MailAddress.TryCreate(email, out _) || request.Password is not { Length: >= 12 and <= 128 }
                || request.Role is not (Roles.Viewer or Roles.Manager))
                return Results.BadRequest();
            if (await db.AdminUsers.AnyAsync(u => u.Email == email)) return Results.Conflict();
            db.AdminUsers.Add(new AdminUser
            {
                Email = email, PasswordHash = Passwords.Hash(request.Password), Role = request.Role,
            });
            await Audit(db, time, Current(http).Email, "add administrator", $"{email} as {request.Role}");
            return Results.NoContent();
        });
        manage.MapDelete("/users/{id:guid}", async (Guid id, HttpContext http, AppDb db, TimeProvider time) =>
        {
            var user = await db.AdminUsers.FindAsync(id);
            if (user is null) return Results.NotFound();
            // Nobody can lock themselves out, so there is always one manager left.
            if (user.Email == Current(http).Email) return Results.BadRequest();
            user.Disabled = true;
            await db.AdminSessions.Where(s => s.AdminUserId == id).ExecuteDeleteAsync();
            await Audit(db, time, Current(http).Email, "disable administrator", user.Email);
            return Results.NoContent();
        });
    }

    private static async Task<IResult> Login(
        LoginRequest request, HttpContext http, AppDb db, TimeProvider time, IConfiguration config)
    {
        var email = Normalise(request.Email);
        var password = request.Password ?? "";
        if (email.Length > 254 || password.Length > 128) return Results.Unauthorized();
        await CreateFirstManager(db, config, time);
        var user = await db.AdminUsers.SingleOrDefaultAsync(u => u.Email == email && !u.Disabled);
        var valid = Passwords.Verify(password, user?.PasswordHash ?? Decoy);
        if (user is null || !valid)
        {
            await Audit(db, time, email, "failed sign-in", "");
            return Results.Unauthorized();
        }

        var token = Secrets.NewToken();
        db.AdminSessions.Add(new AdminSession
        {
            AdminUserId = user.Id, TokenHash = Secrets.Sha256(token), ExpiresAt = Now(time) + SessionLength,
        });
        await Audit(db, time, user.Email, "sign-in", "");
        http.Response.Cookies.Append(Cookie, token, new CookieOptions
        {
            HttpOnly = true, SameSite = SameSiteMode.Strict, Secure = http.Request.IsHttps,
            Path = "/api/admin", MaxAge = SessionLength,
        });
        return Results.Ok(new AdminIdentity(user.Email, user.Role));
    }

    private static async Task<IResult> Logout(HttpContext http, AppDb db)
    {
        var hash = Secrets.Sha256(http.Request.Cookies[Cookie] ?? "");
        await db.AdminSessions.Where(s => s.TokenHash == hash).ExecuteDeleteAsync();
        http.Response.Cookies.Delete(Cookie, new CookieOptions { Path = "/api/admin" });
        return Results.NoContent();
    }

    /// <summary>The first manager comes from Admin:Email and Admin:Password, only while none exists.</summary>
    private static async Task CreateFirstManager(AppDb db, IConfiguration config, TimeProvider time)
    {
        var email = Normalise(config["Admin:Email"]);
        var password = config["Admin:Password"];
        if (email.Length == 0 || password is not { Length: >= 12 } || await db.AdminUsers.AnyAsync()) return;
        db.AdminUsers.Add(new AdminUser { Email = email, PasswordHash = Passwords.Hash(password), Role = Roles.Manager });
        await Audit(db, time, email, "first manager created", "");
    }

    private static Func<EndpointFilterInvocationContext, EndpointFilterDelegate, ValueTask<object?>> Require(string role) =>
        async (context, next) =>
        {
            var http = context.HttpContext;
            var db = http.RequestServices.GetRequiredService<AppDb>();
            var now = Now(http.RequestServices.GetRequiredService<TimeProvider>());
            var hash = Secrets.Sha256(http.Request.Cookies[Cookie] ?? "");
            var user = await db.AdminSessions.Where(s => s.TokenHash == hash && s.ExpiresAt > now)
                .Join(db.AdminUsers.Where(u => !u.Disabled), s => s.AdminUserId, u => u.Id, (s, u) => u)
                .SingleOrDefaultAsync();
            if (user is null) return Results.Unauthorized();
            if (role == Roles.Manager && user.Role != Roles.Manager) return Results.StatusCode(403);
            http.Items["admin"] = new AdminIdentity(user.Email, user.Role);
            http.Response.Headers.CacheControl = "no-store";
            return await next(context);
        };

    private static AdminIdentity Current(HttpContext http) => (AdminIdentity)http.Items["admin"]!;

    private static async Task Audit(AppDb db, TimeProvider time, string actor, string action, string detail)
    {
        db.Audit.Add(new AuditEntry { At = Now(time), Actor = actor, Action = action, Detail = detail });
        await db.SaveChangesAsync();
    }

    private static IQueryable<InstallationRow> Installations(AppDb db, DateTime now, bool staleOnly)
    {
        var online = now - Metrics.OnlineWindow;
        var stale = now - Metrics.StaleAfter;
        return db.Devices.Where(d => !staleOnly || d.LastSeenAt < stale)
            .OrderByDescending(d => d.LastSeenAt).ThenBy(d => d.Id)
            .Select(d => new InstallationRow(
                d.InstallationId, d.AccountId, d.Platform, d.AppVersion, d.RegisteredAt, d.LastSeenAt, d.LastSyncAt,
                d.LastSeenAt > online ? "online" : d.LastSeenAt < stale ? "stale" : "offline"));
    }

    private static IResult Download(string csv, string name) =>
        Results.File(Encoding.UTF8.GetBytes(csv), "text/csv; charset=utf-8", name);

    private static DateTime Now(TimeProvider time) => time.GetUtcNow().UtcDateTime;
    private static string Normalise(string? email) => (email ?? "").Trim().ToLowerInvariant();
}
