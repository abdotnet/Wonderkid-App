namespace DesktopGames.Api;

public static class Roles
{
    /// <summary>Can see and export figures.</summary>
    public const string Viewer = "viewer";
    /// <summary>Can also switch games off, manage administrators and read the audit log.</summary>
    public const string Manager = "manager";
}

public class AdminUser
{
    public Guid Id { get; set; }
    public required string Email { get; set; }
    public required string PasswordHash { get; set; }
    public required string Role { get; set; }
    public bool Disabled { get; set; }
}

public class AdminSession
{
    public Guid Id { get; set; }
    public Guid AdminUserId { get; set; }
    public required string TokenHash { get; set; }
    public DateTime ExpiresAt { get; set; }
}

public class AuditEntry
{
    public long Id { get; set; }
    public DateTime At { get; set; }
    public required string Actor { get; set; }
    public required string Action { get; set; }
    public string Detail { get; set; } = "";
}

/// <summary>Only games that have been changed have a row; every other game is available.</summary>
public class GameSetting
{
    public required string GameId { get; set; }
    public bool Enabled { get; set; }
}

public class Report
{
    public Guid Id { get; set; }
    public DateTime CreatedAt { get; set; }
    public required string Csv { get; set; }
}
