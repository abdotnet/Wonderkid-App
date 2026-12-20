using System.Text;
using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

public record Count(string Name, int Value);
public record Retention(int Days, int Cohort, int Returned);
public record Dashboard(
    int Accounts, int Installations, int Online, int Stale, int ChildProfiles,
    int DailyActive, int WeeklyActive, int MonthlyActive, int AverageSessionSeconds,
    List<Count> Registrations, List<Count> NewInstallations, List<Count> Games,
    List<Count> Versions, List<Retention> Retention);

/// <summary>
/// Definitions. Registered accounts and installations are those that have synced at least once.
/// Online means a heartbeat in the last two minutes; stale means none for seven days. An active
/// user is a child profile with a round or play session in the window. Retention for N days is
/// the share of children first active at least N days ago who were active N or more days later.
/// Activity is dated when it happened, so late uploads fill in the past. Only families that
/// turned sharing on contribute to activity figures.
/// </summary>
public static class Metrics
{
    public static readonly TimeSpan OnlineWindow = TimeSpan.FromMinutes(2);
    public static readonly TimeSpan StaleAfter = TimeSpan.FromDays(7);
    private const long Day = 86_400;

    public static async Task<Dashboard> Build(AppDb db, DateTime now)
    {
        var seconds = new DateTimeOffset(now, TimeSpan.Zero).ToUnixTimeSeconds();
        var latest = seconds + Day;
        var activity = db.Events.Where(e => e.ProfileId != null && (e.Kind == "round" || e.Kind == "session")
                                            && e.OccurredAt <= latest);
        Task<int> Active(int days)
        {
            var since = seconds - days * Day;
            return activity.Where(e => e.OccurredAt > since).Select(e => e.ProfileId).Distinct().CountAsync();
        }

        var monthAgo = seconds - 30 * Day;
        var sessions = db.Events.Where(e => e.Kind == "session" && e.OccurredAt > monthAgo);
        var average = await sessions.AnyAsync() ? await sessions.AverageAsync(e => (double)e.Seconds!) : 0;

        var since30 = now.AddDays(-30);
        var accounts = await db.Accounts.Where(a => a.CreatedAt > since30).Select(a => a.CreatedAt).ToListAsync();
        var devices = await db.Devices.Where(d => d.RegisteredAt > since30).Select(d => d.RegisteredAt).ToListAsync();
        static List<Count> ByDate(List<DateTime> dates) =>
            [.. dates.GroupBy(d => d.ToString("yyyy-MM-dd")).OrderBy(g => g.Key).Select(g => new Count(g.Key, g.Count()))];

        var games = await db.Events.Where(e => e.Kind == "round" && e.GameId != null && e.OccurredAt > monthAgo)
            .GroupBy(e => e.GameId!).Select(g => new { g.Key, Value = g.Count() }).ToListAsync();
        var versions = await db.Devices.GroupBy(d => new { d.AppVersion, d.Platform })
            .Select(g => new { g.Key.AppVersion, g.Key.Platform, Value = g.Count() }).ToListAsync();

        var days = await activity.Select(e => new { e.ProfileId, Day = e.OccurredAt / Day }).Distinct().ToListAsync();
        var profiles = days.GroupBy(d => d.ProfileId)
            .Select(g => (First: g.Min(x => x.Day), Last: g.Max(x => x.Day))).ToList();
        var today = seconds / Day;
        var retention = new[] { 1, 7, 30 }.Select(n =>
        {
            var cohort = profiles.Where(p => p.First <= today - n).ToList();
            return new Retention(n, cohort.Count, cohort.Count(p => p.Last >= p.First + n));
        }).ToList();

        var online = now - OnlineWindow;
        var stale = now - StaleAfter;
        return new Dashboard(
            await db.Accounts.CountAsync(),
            await db.Devices.CountAsync(),
            await db.Devices.CountAsync(d => d.LastSeenAt > online),
            await db.Devices.CountAsync(d => d.LastSeenAt < stale),
            await db.Profiles.CountAsync(p => !p.Deleted && p.Revision > 0),
            await Active(1), await Active(7), await Active(30),
            (int)Math.Round(average),
            ByDate(accounts), ByDate(devices),
            [.. games.OrderByDescending(g => g.Value).ThenBy(g => g.Key).Select(g => new Count(g.Key, g.Value))],
            [.. versions.OrderByDescending(v => v.Value).Select(v => new Count($"{v.AppVersion} {v.Platform}", v.Value))],
            retention);
    }

    public static string Csv(Dashboard d)
    {
        var csv = new StringBuilder("section,name,value\r\n");
        void Row(string section, string name, object value) =>
            csv.Append($"{Cell(section)},{Cell(name)},{Cell(value.ToString()!)}\r\n");
        Row("total", "parent accounts", d.Accounts);
        Row("total", "installations", d.Installations);
        Row("total", "online now", d.Online);
        Row("total", "stale installations", d.Stale);
        Row("total", "child profiles", d.ChildProfiles);
        Row("active", "daily", d.DailyActive);
        Row("active", "weekly", d.WeeklyActive);
        Row("active", "monthly", d.MonthlyActive);
        Row("sessions", "average seconds (30 days)", d.AverageSessionSeconds);
        foreach (var (section, list) in new[]
        {
            ("registrations", d.Registrations), ("new installations", d.NewInstallations),
            ("rounds by game (30 days)", d.Games), ("app versions", d.Versions),
        })
            foreach (var item in list) Row(section, item.Name, item.Value);
        foreach (var r in d.Retention) Row("retention", $"day {r.Days}", $"{r.Returned} of {r.Cohort}");
        return csv.ToString();
    }

    /// <summary>Quoted, and never readable as a spreadsheet formula: some values come from devices.</summary>
    public static string Cell(string value)
    {
        if (value.Length > 0 && "=+-@\t\r".Contains(value[0])) value = "'" + value;
        return $"\"{value.Replace("\"", "\"\"")}\"";
    }
}
