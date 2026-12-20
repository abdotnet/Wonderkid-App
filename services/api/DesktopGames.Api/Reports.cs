using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

/// <summary>Stores a summary once a week, and emails it to Admin:ReportRecipients if set.</summary>
public class Reports(IServiceScopeFactory scopes, TimeProvider time, ILogger<Reports> logger) : BackgroundService
{
    protected override async Task ExecuteAsync(CancellationToken stopping)
    {
        using var timer = new PeriodicTimer(TimeSpan.FromHours(1), time);
        while (await timer.WaitForNextTickAsync(stopping))
        {
            try
            {
                using var scope = scopes.CreateScope();
                var services = scope.ServiceProvider;
                await CreateIfDue(
                    services.GetRequiredService<AppDb>(), time.GetUtcNow().UtcDateTime,
                    services.GetRequiredService<IResetEmailSender>(),
                    services.GetRequiredService<IConfiguration>());
            }
            catch (Exception e)
            {
                logger.LogError(e, "Could not create the weekly report");
            }
        }
    }

    public static async Task<bool> CreateIfDue(
        AppDb db, DateTime now, IResetEmailSender sender, IConfiguration config)
    {
        var due = now.AddDays(-7);
        if (await db.Reports.AnyAsync(r => r.CreatedAt > due)) return false;
        var csv = Metrics.Csv(await Metrics.Build(db, now));
        db.Reports.Add(new Report { CreatedAt = now, Csv = csv });
        await db.SaveChangesAsync();
        var recipients = config["Admin:ReportRecipients"] ?? "";
        foreach (var to in recipients.Split(',', StringSplitOptions.RemoveEmptyEntries | StringSplitOptions.TrimEntries))
            await sender.SendReportAsync(to, csv);
        return true;
    }
}
