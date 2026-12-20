using System.Net;
using System.Net.Mail;

namespace DesktopGames.Api;

public interface IResetEmailSender
{
    Task SendAsync(string email, string link);
    Task SendReportAsync(string email, string csv) => Task.CompletedTask;
}

/// <summary>Development only: prints the link instead of emailing it.</summary>
public class LoggingEmailSender(ILogger<LoggingEmailSender> logger) : IResetEmailSender
{
    public Task SendAsync(string email, string link)
    {
        logger.LogWarning("Password reset link: {Link}", link);
        return Task.CompletedTask;
    }
}

public class SmtpEmailSender(IConfiguration config) : IResetEmailSender
{
    public Task SendAsync(string email, string link) => Send(email, "Reset your WonderKid Games password",
        $"Use this link within 30 minutes to choose a new password:\n\n{link}\n\nIf you did not ask for this, ignore this email.");

    public Task SendReportAsync(string email, string csv) => Send(email, "WonderKid Games weekly report", csv);

    private async Task Send(string to, string subject, string body)
    {
        var smtp = config.GetSection("Smtp");
        using var client = new SmtpClient(smtp["Host"], smtp.GetValue("Port", 587))
        {
            EnableSsl = true,
            Credentials = new NetworkCredential(smtp["User"], smtp["Password"]),
        };
        await client.SendMailAsync(smtp["From"]!, to, subject, body);
    }
}
