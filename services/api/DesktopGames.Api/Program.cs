using System.Threading.RateLimiting;
using DesktopGames.Api;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddDbContext<AppDb>(o => o.UseNpgsql(builder.Configuration.GetConnectionString("Db")));
builder.Services.AddSingleton(TimeProvider.System);
builder.WebHost.ConfigureKestrel(o => o.Limits.MaxRequestBodySize = 16 * 1024);
builder.Services.AddRateLimiter(o =>
{
    o.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
    // Behind a reverse proxy, configure forwarded headers or every client shares one limit.
    o.AddPolicy(Endpoints.Throttle, context => RateLimitPartition.GetFixedWindowLimiter(
        context.Connection.RemoteIpAddress?.ToString() ?? "unknown",
        _ => new FixedWindowRateLimiterOptions { PermitLimit = 20, Window = TimeSpan.FromMinutes(1) }));
});

if (!string.IsNullOrEmpty(builder.Configuration["Smtp:Host"]))
    builder.Services.AddSingleton<IResetEmailSender, SmtpEmailSender>();
else if (builder.Environment.IsDevelopment())
    builder.Services.AddSingleton<IResetEmailSender, LoggingEmailSender>();
else
    throw new InvalidOperationException("Smtp:Host must be configured outside Development.");

if (string.IsNullOrEmpty(builder.Configuration["PublicUrl"]))
    throw new InvalidOperationException("PublicUrl must be configured; reset links are built from it.");

builder.Services.AddHostedService<Reports>();

var app = builder.Build();

if (!app.Environment.IsDevelopment())
{
    app.UseHsts();
    app.UseHttpsRedirection();
}
app.Use((context, next) =>
{
    var headers = context.Response.Headers;
    headers.XContentTypeOptions = "nosniff";
    headers.XFrameOptions = "DENY";
    headers["Referrer-Policy"] = "no-referrer";
    // The exported admin app uses inline bootstrap scripts.
    if (context.Request.Path.StartsWithSegments("/admin"))
        headers.ContentSecurityPolicy =
            "default-src 'self'; script-src 'self' 'unsafe-inline'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'";
    return next();
});
app.UseDefaultFiles();
app.UseStaticFiles();
app.UseRateLimiter();
app.MapAccountEndpoints();
app.MapSyncEndpoints();
app.MapAdminEndpoints();
app.Run();

public partial class Program;
