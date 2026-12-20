using System.Text.Json;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;

namespace DesktopGames.Api;

public record EventRequest(string? Id, long Seq, string? Kind, JsonElement Payload, long OccurredAt);
public record PushRequest(EventRequest[]? Events);
public record PushResponse(List<string> Accepted, List<string> Rejected);

/// <summary>
/// Receives the changes queued on family computers. Each event is stored once, however often it
/// is sent. Rounds and points only accumulate; for profiles the highest revision wins and a
/// deletion is final.
/// </summary>
public static class Sync
{
    private const int MaxEvents = 50;
    private const int MaxPayload = 2048;

    public static void MapSyncEndpoints(this IEndpointRouteBuilder app) =>
        app.MapPost("/api/sync/events", Push).WithMetadata(new RequestSizeLimitAttribute(128 * 1024));

    private static async Task<IResult> Push(PushRequest request, HttpRequest http, AppDb db, TimeProvider time)
    {
        var now = time.GetUtcNow().UtcDateTime;
        var device = await Devices.Authenticate(http, db, now);
        if (device is null) return Results.Unauthorized();
        if (request.Events is not { Length: <= MaxEvents } events) return Results.BadRequest();

        var accountId = device.AccountId;
        var ids = events.Select(e => Guid.TryParse(e.Id, out var id) ? id : Guid.Empty).ToList();
        var stored = (await db.Events.Where(e => e.AccountId == accountId && ids.Contains(e.Id))
            .Select(e => e.Id).ToListAsync()).ToHashSet();
        var profiles = new Dictionary<Guid, ChildProfile>();
        var response = new PushResponse([], []);

        foreach (var (e, id) in events.Zip(ids))
        {
            if (id != Guid.Empty && stored.Contains(id))
            {
                response.Accepted.Add(e.Id!);
                continue;
            }
            if (id == Guid.Empty || await Apply(db, profiles, accountId, e) is not { } payload)
            {
                if (e.Id is not null) response.Rejected.Add(e.Id);
                continue;
            }
            db.Events.Add(new SyncEvent
            {
                Id = id, AccountId = accountId, DeviceId = device.Id, Seq = e.Seq, Kind = e.Kind!,
                GameId = e.Kind == "round" ? e.Payload.GetProperty("gameId").GetString() : null,
                ProfileId = Text(e.Payload, "profileId", 36, out var who) && Guid.TryParse(who, out var child)
                    ? child : null,
                Seconds = e.Kind == "session" ? e.Payload.GetProperty("seconds").GetInt32() : null,
                Payload = payload, OccurredAt = e.OccurredAt, ReceivedAt = now,
            });
            stored.Add(id);
            response.Accepted.Add(e.Id!);
        }

        device.LastSyncAt = now;
        try
        {
            await db.SaveChangesAsync();
        }
        catch (DbUpdateException)
        {
            // The same batch arrived twice at once. The computer will simply send it again.
            return Results.StatusCode(StatusCodes.Status503ServiceUnavailable);
        }
        return Results.Ok(response);
    }

    /// <summary>Checks and applies an event. Returns what to keep of it, or null if it is malformed.</summary>
    private static async Task<string?> Apply(
        AppDb db, Dictionary<Guid, ChildProfile> cache, Guid accountId, EventRequest e)
    {
        var p = e.Payload;
        if (p.ValueKind != JsonValueKind.Object || p.GetRawText().Length > MaxPayload) return null;
        // The parent turned sharing off: erase what is held about their children.
        if (e.Kind == "forget-children")
        {
            await db.Events.Where(x => x.AccountId == accountId && x.Kind != "forget-children").LoadAsync();
            db.Events.RemoveRange(
                db.Events.Local.Where(x => x.AccountId == accountId && x.Kind != "forget-children").ToList());
            await db.Profiles.Where(x => x.AccountId == accountId).LoadAsync();
            db.Profiles.RemoveRange(db.Profiles.Local.Where(x => x.AccountId == accountId).ToList());
            cache.Clear();
            return "{}";
        }
        if (!Text(p, "profileId", 36, out var raw) || !Guid.TryParse(raw, out var profileId)) return null;

        var keep = p.GetRawText();
        switch (e.Kind)
        {
            case "points":
                return Number(p, "amount", out _) ? keep : null;
            case "round":
                return Text(p, "gameId", 40, out _) && Number(p, "stars", out var stars) && stars is >= 0 and <= 3
                    ? keep : null;
            case "session":
                return Number(p, "seconds", out var length) && length is > 0 and <= 86_400 ? keep : null;
            case "profile":
                if (!Text(p, "nickname", 40, out var nickname) || !Text(p, "avatar", 20, out var avatar)
                    || !Number(p, "age", out var age) || age is < 1 or > 17 || !Number(p, "revision", out var revision))
                    return null;
                var profile = await Find(db, cache, accountId, profileId);
                if (!profile.Deleted && revision > profile.Revision)
                {
                    profile.Nickname = nickname;
                    profile.Avatar = avatar;
                    profile.Age = (int)age;
                    profile.Revision = revision;
                }
                return profile.Deleted ? "{}" : keep;
            case "profile-deleted":
                var deleted = await Find(db, cache, accountId, profileId);
                (deleted.Deleted, deleted.Nickname, deleted.Avatar, deleted.Age) = (true, "", "", 0);
                // Forget the child's name in the stored history as well.
                var history = await db.Events.Where(x => x.AccountId == accountId && x.Kind == "profile").ToListAsync();
                var mine = history.Concat(db.Events.Local.Where(x => x.AccountId == accountId && x.Kind == "profile"));
                foreach (var old in mine.Where(x => x.Payload.Contains(raw, StringComparison.OrdinalIgnoreCase)))
                    old.Payload = "{}";
                return keep;
            default:
                return null;
        }
    }

    private static async Task<ChildProfile> Find(
        AppDb db, Dictionary<Guid, ChildProfile> cache, Guid accountId, Guid profileId)
    {
        if (cache.TryGetValue(profileId, out var cached)) return cached;
        var profile = await db.Profiles.SingleOrDefaultAsync(x => x.AccountId == accountId && x.Id == profileId);
        if (profile is null) db.Profiles.Add(profile = new ChildProfile { Id = profileId, AccountId = accountId });
        return cache[profileId] = profile;
    }

    private static bool Text(JsonElement p, string name, int max, out string value)
    {
        value = p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.String ? v.GetString()! : "";
        return value.Length > 0 && value.Length <= max;
    }

    private static bool Number(JsonElement p, string name, out long value)
    {
        value = 0;
        return p.TryGetProperty(name, out var v) && v.ValueKind == JsonValueKind.Number && v.TryGetInt64(out value);
    }
}
