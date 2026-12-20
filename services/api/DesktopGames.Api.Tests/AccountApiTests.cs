using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DesktopGames.Api;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Data.Sqlite;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace DesktopGames.Api.Tests;

public sealed class Api : WebApplicationFactory<Program>, IResetEmailSender
{
    private readonly SqliteConnection _db = new("Data Source=:memory:");
    public List<string> Links { get; } = [];
    public TestClock Clock { get; } = new();

    public Task SendAsync(string email, string link)
    {
        Links.Add(link);
        return Task.CompletedTask;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        _db.Open();
        builder.UseEnvironment("Development");
        builder.UseSetting("Admin:Email", "boss@example.com");
        builder.UseSetting("Admin:Password", "a long admin password");
        builder.ConfigureServices(services =>
        {
            services.RemoveAll<DbContextOptions<AppDb>>();
            services.RemoveAll<IDbContextOptionsConfiguration<AppDb>>();
            services.AddDbContext<AppDb>(o => o.UseSqlite(_db));
            services.AddSingleton<IResetEmailSender>(this);
            services.AddSingleton<TimeProvider>(Clock);
        });
    }

    public HttpClient Start()
    {
        var client = CreateClient();
        using var scope = Services.CreateScope();
        scope.ServiceProvider.GetRequiredService<AppDb>().Database.EnsureCreated();
        return client;
    }

    protected override void Dispose(bool disposing)
    {
        base.Dispose(disposing);
        _db.Dispose();
    }
}

public sealed class TestClock : TimeProvider
{
    public TimeSpan Offset { get; set; }
    public override DateTimeOffset GetUtcNow() => base.GetUtcNow() + Offset;
}

public sealed class AccountApiTests : IDisposable
{
    private const string Email = "ada@example.com";
    private const string Password = "correct horse";
    private static readonly string Hash = Passwords.Hash(Password);

    private const string AdminEmail = "boss@example.com";
    private const string AdminPassword = "a long admin password";
    private static readonly Installation Computer = new(Guid.NewGuid(), "windows", "0.1.0");

    private readonly Api _api = new();
    private readonly HttpClient _client;

    public AccountApiTests() => _client = _api.Start();
    public void Dispose() => _api.Dispose();

    private Task<HttpResponseMessage> Register(Guid id, string email = Email, string? hash = null) =>
        _client.PostAsJsonAsync("/api/accounts/register", new RegisterRequest(id, "Ada", email, hash ?? Hash, Computer));

    private Task<HttpResponseMessage> Link(string password) =>
        _client.PostAsJsonAsync("/api/accounts/link", new LinkRequest(Email, password, Computer));

    private Task<HttpResponseMessage> Heartbeat(string token)
    {
        var request = new HttpRequestMessage(HttpMethod.Get, "/api/accounts/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        return _client.SendAsync(request);
    }

    private async Task<string> RequestReset()
    {
        var response = await _client.PostAsJsonAsync("/api/password-reset/request", new ResetRequest(Email));
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        return _api.Links[^1].Split("token=")[1];
    }

    private Task<HttpResponseMessage> Confirm(string token, string password) =>
        _client.PostAsync("/reset-password", new FormUrlEncodedContent(
            new Dictionary<string, string> { ["token"] = token, ["password"] = password }));

    [Fact]
    public async Task Registers_a_device_that_can_then_send_heartbeats()
    {
        var response = await Register(Guid.NewGuid());
        var link = await response.Content.ReadFromJsonAsync<DeviceLink>();

        var me = await (await Heartbeat(link!.DeviceToken)).Content.ReadFromJsonAsync<Me>();
        Assert.Equal(Hash, me!.PasswordHash);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Heartbeat("nope")).StatusCode);
    }

    [Fact]
    public async Task Retry_succeeds_but_nobody_else_can_claim_the_email_or_id()
    {
        var id = Guid.NewGuid();
        await Register(id);
        Assert.Equal(HttpStatusCode.OK, (await Register(id)).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Register(Guid.NewGuid(), "ADA@example.com")).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Register(id, hash: Passwords.Hash("other password"))).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict, (await Register(id, "eve@example.com")).StatusCode);
    }

    [Theory]
    [InlineData("plaintext")]
    [InlineData("$argon2id$v=19$m=999999,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$k9ohroejZy1PN5E1SbHNPug6vB8eQAahb5SOAp6iGF4")]
    [InlineData("$argon2id$v=19$m=19456,t=9,p=1$c29tZXNhbHRzb21lc2FsdA$k9ohroejZy1PN5E1SbHNPug6vB8eQAahb5SOAp6iGF4")]
    public async Task Rejects_hashes_it_will_not_evaluate(string hash) =>
        Assert.Equal(HttpStatusCode.BadRequest, (await Register(Guid.NewGuid(), hash: hash)).StatusCode);

    [Fact]
    public async Task Links_only_with_the_right_password()
    {
        await Register(Guid.NewGuid());
        Assert.Equal(HttpStatusCode.Unauthorized, (await Link("wrong password")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Link(Password)).StatusCode);
    }

    [Fact]
    public async Task Reset_changes_the_password_once()
    {
        await Register(Guid.NewGuid());
        var token = await RequestReset();
        Assert.StartsWith("http://localhost:5112/reset-password?token=", _api.Links[0]);

        Assert.Equal(HttpStatusCode.OK, (await Confirm(token, "brand new password")).StatusCode);
        Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(token, "another password")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Link(Password)).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await Link("brand new password")).StatusCode);
    }

    [Fact]
    public async Task Reset_links_expire()
    {
        await Register(Guid.NewGuid());
        var token = await RequestReset();
        _api.Clock.Offset = TimeSpan.FromMinutes(31);
        Assert.Equal(HttpStatusCode.BadRequest, (await Confirm(token, "brand new password")).StatusCode);
    }

    [Fact]
    public async Task Reset_request_does_not_reveal_unknown_emails()
    {
        var response = await _client.PostAsJsonAsync("/api/password-reset/request", new ResetRequest(Email));
        Assert.Equal(HttpStatusCode.Accepted, response.StatusCode);
        Assert.Empty(_api.Links);
    }

    [Fact]
    public async Task Reset_page_escapes_the_token()
    {
        var html = await _client.GetStringAsync("/reset-password?token=%22%3E%3Cscript%3E");
        Assert.DoesNotContain("<script>", html);
    }

    [Fact]
    public async Task Throttles_password_guessing()
    {
        HttpResponseMessage last = null!;
        for (var i = 0; i < 21; i++) last = await Link("wrong password");
        Assert.Equal(HttpStatusCode.TooManyRequests, last.StatusCode);
    }

    private async Task<string> Enrol()
    {
        var response = await Register(Guid.NewGuid());
        return (await response.Content.ReadFromJsonAsync<DeviceLink>())!.DeviceToken;
    }

    private static object Event(string kind, object payload, Guid? id = null) =>
        new { id = (id ?? Guid.NewGuid()).ToString(), seq = 1, kind, payload, occurredAt = 1000 };

    private static object Profile(Guid profileId, string nickname, int revision) =>
        Event("profile", new { profileId, nickname, age = 6, avatar = "fox", revision });

    private async Task<PushResponse> Push(string token, params object[] events)
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/sync/events")
        {
            Content = JsonContent.Create(new { events }),
        };
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        var response = await _client.SendAsync(request);
        response.EnsureSuccessStatusCode();
        return (await response.Content.ReadFromJsonAsync<PushResponse>())!;
    }

    private T Query<T>(Func<AppDb, T> query)
    {
        using var scope = _api.Services.CreateScope();
        return query(scope.ServiceProvider.GetRequiredService<AppDb>());
    }

    [Fact]
    public async Task Sending_an_event_twice_stores_it_once()
    {
        var token = await Enrol();
        var profileId = Guid.NewGuid();
        var round = Event("round", new { profileId, gameId = "math-master", stars = 3 });

        Assert.Single((await Push(token, round, round)).Accepted.Distinct());
        Assert.Single((await Push(token, round)).Accepted);
        Assert.Equal(1, Query(db => db.Events.Count()));
    }

    [Fact]
    public async Task Malformed_events_are_rejected_without_blocking_good_ones()
    {
        var token = await Enrol();
        var profileId = Guid.NewGuid();
        var result = await Push(token,
            Event("mystery", new { profileId }),
            Event("round", new { profileId, gameId = "math-master", stars = 9 }),
            Event("points", new { profileId, amount = 30 }));
        Assert.Equal((1, 2), (result.Accepted.Count, result.Rejected.Count));
    }

    [Fact]
    public async Task Newest_profile_revision_wins_and_deletion_is_final()
    {
        var token = await Enrol();
        var id = Guid.NewGuid();
        await Push(token, Profile(id, "Mia", 2));
        await Push(token, Profile(id, "Old name", 1));
        Assert.Equal("Mia", Query(db => db.Profiles.Single().Nickname));

        await Push(token, Event("profile-deleted", new { profileId = id }));
        await Push(token, Profile(id, "Mia", 3));
        Assert.Equal("", Query(db => db.Profiles.Single().Nickname));
        var kept = Query(db => db.Events.Where(e => e.Kind == "profile").Select(e => e.Payload).ToList());
        Assert.All(kept, payload => Assert.Equal("{}", payload));
    }

    [Fact]
    public async Task Uploading_needs_a_valid_device_token()
    {
        var request = new HttpRequestMessage(HttpMethod.Post, "/api/sync/events")
        {
            Content = JsonContent.Create(new { events = Array.Empty<object>() }),
        };
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.SendAsync(request)).StatusCode);
    }

    [Fact]
    public async Task Old_tokens_are_renewed_without_locking_out_a_computer_that_missed_the_reply()
    {
        var first = await Enrol();
        _api.Clock.Offset = TimeSpan.FromDays(31);
        var renewed = (await (await Heartbeat(first)).Content.ReadFromJsonAsync<Me>())!.NewToken;
        Assert.NotNull(renewed);

        // The reply was lost: the old token still works and yields another replacement.
        var again = (await (await Heartbeat(first)).Content.ReadFromJsonAsync<Me>())!.NewToken;
        Assert.NotNull(again);
        Assert.Equal(HttpStatusCode.OK, (await Heartbeat(again!)).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Heartbeat(first)).StatusCode);

        _api.Clock.Offset = TimeSpan.FromDays(300);
        Assert.Equal(HttpStatusCode.Unauthorized, (await Heartbeat(again!)).StatusCode);
    }

    private async Task<HttpClient> SignedIn(string email = AdminEmail, string password = AdminPassword)
    {
        var admin = _api.CreateClient();
        var response = await admin.PostAsJsonAsync("/api/admin/login", new LoginRequest(email, password));
        response.EnsureSuccessStatusCode();
        return admin;
    }

    private static object Activity(string kind, Guid profileId, int daysAgo, object? payload = null) => new
    {
        id = Guid.NewGuid().ToString(), seq = 1, kind,
        payload = payload ?? new { profileId, gameId = "math-master", stars = 2 },
        occurredAt = DateTimeOffset.UtcNow.AddDays(-daysAgo).ToUnixTimeSeconds(),
    };

    [Fact]
    public async Task Dashboard_counts_active_users_sessions_and_retention()
    {
        var token = await Enrol();
        var mia = Guid.NewGuid();
        var leo = Guid.NewGuid();
        await Push(token, Profile(mia, "Mia", 1), Profile(leo, "Leo", 1),
            Activity("round", mia, 10), Activity("round", mia, 0), Activity("round", leo, 20),
            Activity("session", mia, 0, new { profileId = mia, seconds = 100 }),
            Activity("session", mia, 2, new { profileId = mia, seconds = 300 }));

        var admin = await SignedIn();
        var d = (await admin.GetFromJsonAsync<Dashboard>("/api/admin/dashboard"))!;
        Assert.Equal((1, 1, 1, 0, 2), (d.Accounts, d.Installations, d.Online, d.Stale, d.ChildProfiles));
        Assert.Equal((1, 1, 2, 200), (d.DailyActive, d.WeeklyActive, d.MonthlyActive, d.AverageSessionSeconds));
        Assert.Equal(new Count("math-master", 3), Assert.Single(d.Games));
        Assert.Equal(new Retention(7, 2, 1), d.Retention[1]);

        var row = Assert.Single((await admin.GetFromJsonAsync<List<InstallationRow>>("/api/admin/installations"))!);
        Assert.Equal("online", row.Status);
        var export = await admin.GetStringAsync("/api/admin/export/metrics.csv");
        Assert.Contains("\"active\",\"monthly\",\"2\"", export);
        Assert.DoesNotContain("Mia", export + await admin.GetStringAsync("/api/admin/export/installations.csv"));
    }

    [Fact]
    public async Task Admin_api_needs_a_session_and_the_right_role()
    {
        Assert.Equal(HttpStatusCode.Unauthorized, (await _client.GetAsync("/api/admin/dashboard")).StatusCode);
        var wrong = await _client.PostAsJsonAsync("/api/admin/login", new LoginRequest(AdminEmail, "wrong password here"));
        Assert.Equal(HttpStatusCode.Unauthorized, wrong.StatusCode);

        var manager = await SignedIn();
        var added = await manager.PostAsJsonAsync("/api/admin/users",
            new NewAdmin("view@example.com", "viewer password 1", "viewer"));
        added.EnsureSuccessStatusCode();
        var viewer = await SignedIn("view@example.com", "viewer password 1");
        (await viewer.GetAsync("/api/admin/dashboard")).EnsureSuccessStatusCode();
        var change = await viewer.PutAsJsonAsync("/api/admin/games", new GameRow("math-master", false));
        Assert.Equal(HttpStatusCode.Forbidden, change.StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await viewer.GetAsync("/api/admin/audit")).StatusCode);

        var users = (await manager.GetFromJsonAsync<List<AdminRow>>("/api/admin/users"))!;
        await manager.DeleteAsync($"/api/admin/users/{users.Single(u => u.Role == "viewer").Id}");
        Assert.Equal(HttpStatusCode.Unauthorized, (await viewer.GetAsync("/api/admin/dashboard")).StatusCode);

        await manager.PostAsync("/api/admin/logout", null);
        Assert.Equal(HttpStatusCode.Unauthorized, (await manager.GetAsync("/api/admin/me")).StatusCode);
    }

    [Fact]
    public async Task A_switched_off_game_reaches_devices_and_is_audited()
    {
        var token = await Enrol();
        var admin = await SignedIn();
        (await admin.PutAsJsonAsync("/api/admin/games", new GameRow("math-master", false))).EnsureSuccessStatusCode();
        var me = await (await Heartbeat(token)).Content.ReadFromJsonAsync<Me>();
        Assert.Equal(["math-master"], me!.UnavailableGames);
        Assert.Contains(Query(db => db.Audit.ToList()), a => a.Action == "game off" && a.Actor == AdminEmail);
    }

    [Fact]
    public async Task Withdrawing_consent_and_deleting_the_account_erase_data()
    {
        var token = await Enrol();
        var mia = Guid.NewGuid();
        await Push(token, Profile(mia, "Mia", 1), Activity("round", mia, 0));
        await Push(token, Event("forget-children", new { }));
        Assert.Equal((0, 1), Query(db => (db.Profiles.Count(), db.Events.Count())));

        await Push(token, Profile(mia, "Mia", 2));
        var request = new HttpRequestMessage(HttpMethod.Delete, "/api/accounts/me");
        request.Headers.Authorization = new AuthenticationHeaderValue("Bearer", token);
        Assert.Equal(HttpStatusCode.NoContent, (await _client.SendAsync(request)).StatusCode);
        Assert.Equal((0, 0, 0, 0),
            Query(db => (db.Accounts.Count(), db.Devices.Count(), db.Profiles.Count(), db.Events.Count())));
    }

    [Fact]
    public async Task A_report_is_stored_once_a_week()
    {
        using var scope = _api.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<AppDb>();
        var config = scope.ServiceProvider.GetRequiredService<Microsoft.Extensions.Configuration.IConfiguration>();
        var now = DateTime.UtcNow;
        Assert.True(await Reports.CreateIfDue(db, now, _api, config));
        Assert.False(await Reports.CreateIfDue(db, now.AddDays(6), _api, config));
        Assert.True(await Reports.CreateIfDue(db, now.AddDays(8), _api, config));
    }

    /// <summary>The same vector as src-tauri/src/accounts_tests.rs: hashes move between the two.</summary>
    [Fact]
    public void Hashes_match_the_desktop_app()
    {
        const string shared = "$argon2id$v=19$m=19456,t=2,p=1$c29tZXNhbHRzb21lc2FsdA$k9ohroejZy1PN5E1SbHNPug6vB8eQAahb5SOAp6iGF4";
        Assert.Equal(shared, Passwords.Hash(Password, "somesaltsomesalt"u8.ToArray()));
        Assert.True(Passwords.Verify(Password, shared));
    }
}
