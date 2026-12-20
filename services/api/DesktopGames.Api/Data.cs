using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

public class Account
{
    /// <summary>The UUID created on the parent's computer.</summary>
    public Guid Id { get; set; }
    public required string Name { get; set; }
    public required string Email { get; set; }
    public required string PasswordHash { get; set; }
    public DateTime CreatedAt { get; set; }
}

public class Device
{
    public Guid Id { get; set; }
    public Guid AccountId { get; set; }
    /// <summary>The random id the desktop app gave itself.</summary>
    public Guid InstallationId { get; set; }
    public required string TokenHash { get; set; }
    public string? PreviousTokenHash { get; set; }
    public DateTime TokenIssuedAt { get; set; }
    public required string Platform { get; set; }
    public required string AppVersion { get; set; }
    public DateTime RegisteredAt { get; set; }
    public DateTime LastSeenAt { get; set; }
    public DateTime? LastSyncAt { get; set; }
}

public class ChildProfile
{
    public Guid Id { get; set; }
    public Guid AccountId { get; set; }
    public string Nickname { get; set; } = "";
    public string Avatar { get; set; } = "";
    public int Age { get; set; }
    public long Revision { get; set; }
    public bool Deleted { get; set; }
}

/// <summary>One change made on a family computer, kept once.</summary>
public class SyncEvent
{
    public Guid Id { get; set; }
    public Guid AccountId { get; set; }
    public Guid DeviceId { get; set; }
    public long Seq { get; set; }
    public required string Kind { get; set; }
    public string? GameId { get; set; }
    public Guid? ProfileId { get; set; }
    /// <summary>Length of a play session.</summary>
    public int? Seconds { get; set; }
    public required string Payload { get; set; }
    public long OccurredAt { get; set; }
    public DateTime ReceivedAt { get; set; }
}

public class PasswordReset
{
    public Guid Id { get; set; }
    public Guid AccountId { get; set; }
    public required string TokenHash { get; set; }
    public DateTime ExpiresAt { get; set; }
}

public class AppDb(DbContextOptions<AppDb> options) : DbContext(options)
{
    public DbSet<Account> Accounts => Set<Account>();
    public DbSet<Device> Devices => Set<Device>();
    public DbSet<PasswordReset> PasswordResets => Set<PasswordReset>();
    public DbSet<ChildProfile> Profiles => Set<ChildProfile>();
    public DbSet<SyncEvent> Events => Set<SyncEvent>();
    public DbSet<AdminUser> AdminUsers => Set<AdminUser>();
    public DbSet<AdminSession> AdminSessions => Set<AdminSession>();
    public DbSet<AuditEntry> Audit => Set<AuditEntry>();
    public DbSet<GameSetting> GameSettings => Set<GameSetting>();
    public DbSet<Report> Reports => Set<Report>();

    protected override void OnModelCreating(ModelBuilder model)
    {
        model.Entity<Account>(a =>
        {
            a.Property(x => x.Name).HasMaxLength(100);
            a.Property(x => x.Email).HasMaxLength(254);
            a.Property(x => x.PasswordHash).HasMaxLength(256);
            a.HasIndex(x => x.Email).IsUnique();
        });
        model.Entity<Device>(d =>
        {
            d.HasIndex(x => x.TokenHash).IsUnique();
            d.HasIndex(x => x.PreviousTokenHash);
            d.HasIndex(x => new { x.AccountId, x.InstallationId }).IsUnique();
            d.Property(x => x.Platform).HasMaxLength(20);
            d.Property(x => x.AppVersion).HasMaxLength(20);
            d.HasOne<Account>().WithMany().HasForeignKey(x => x.AccountId);
        });
        model.Entity<ChildProfile>(p =>
        {
            // Keyed by account too, so one family's ids can never collide with another's.
            p.HasKey(x => new { x.AccountId, x.Id });
            p.Property(x => x.Nickname).HasMaxLength(40);
            p.Property(x => x.Avatar).HasMaxLength(20);
            p.HasOne<Account>().WithMany().HasForeignKey(x => x.AccountId);
        });
        model.Entity<SyncEvent>(e =>
        {
            e.HasKey(x => new { x.AccountId, x.Id });
            e.Property(x => x.Kind).HasMaxLength(20);
            e.Property(x => x.GameId).HasMaxLength(40);
            e.HasIndex(x => x.GameId);
            e.HasIndex(x => new { x.Kind, x.OccurredAt });
            e.HasOne<Account>().WithMany().HasForeignKey(x => x.AccountId);
        });
        model.Entity<AdminUser>(a =>
        {
            a.Property(x => x.Email).HasMaxLength(254);
            a.Property(x => x.PasswordHash).HasMaxLength(256);
            a.Property(x => x.Role).HasMaxLength(20);
            a.HasIndex(x => x.Email).IsUnique();
        });
        model.Entity<AdminSession>(s =>
        {
            s.HasIndex(x => x.TokenHash).IsUnique();
            s.HasOne<AdminUser>().WithMany().HasForeignKey(x => x.AdminUserId);
        });
        model.Entity<GameSetting>(g =>
        {
            g.HasKey(x => x.GameId);
            g.Property(x => x.GameId).HasMaxLength(40);
        });
        model.Entity<PasswordReset>(r =>
        {
            r.HasIndex(x => x.TokenHash).IsUnique();
            r.HasOne<Account>().WithMany().HasForeignKey(x => x.AccountId);
        });
    }
}
