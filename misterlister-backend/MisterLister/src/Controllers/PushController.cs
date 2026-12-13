using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using MisterLister.Database;
using MisterLister.Models.Api;
using MisterLister.Models.Database;
using MisterLister.Services;

namespace MisterLister.Controllers;

public class PushController(
    AppDbContext _db,
    PushService _push
): Controller
{
    private const int MaxListsPerDevice = 500;

    [HttpGet("api/v1/push/public-key")]
    public IActionResult GetPublicKey() => Ok(new { publicKey = _push.PublicKey });

    /// <summary>Registers the device and replaces the set of lists it is subscribed to.</summary>
    [HttpPut("api/v1/push/subscription")]
    [EnableRateLimiting(Constants.RATELIMIT_POLICY)]
    public async Task<IActionResult> PutSubscription([FromBody] PushSubscriptionDTO dto)
    {
        if(!PushService.IsAllowedEndpoint(dto.Endpoint)
           || string.IsNullOrWhiteSpace(dto.P256dh)
           || string.IsNullOrWhiteSpace(dto.Auth)
           || dto.Endpoint.Length > 2048
           || dto.ListKeys.Count > MaxListsPerDevice)
            throw new ApiError(ErrorCode.BadRequest, "Invalid push subscription");

        var device = await _db.PushDevices
            .Include(e => e.Lists)
            .FirstOrDefaultAsync(e => e.Endpoint == dto.Endpoint);
        if(device == null)
        {
            device = new PushDevice { Endpoint = dto.Endpoint };
            _db.PushDevices.Add(device);
        }
        device.P256dh = dto.P256dh;
        device.Auth = dto.Auth;

        var wanted = dto.ListKeys.ToHashSet();
        device.Lists.RemoveAll(e => !wanted.Contains(e.ListKey));
        var existing = device.Lists.Select(e => e.ListKey).ToHashSet();
        foreach(var key in wanted.Where(k => !existing.Contains(k)))
            device.Lists.Add(new ListSubscription { ListKey = key });

        await _db.SaveChangesAsync();
        return Ok();
    }

    /// <summary>Removes the device and all its list subscriptions.</summary>
    [HttpPost("api/v1/push/unsubscribe")]
    [EnableRateLimiting(Constants.RATELIMIT_POLICY)]
    public async Task<IActionResult> Unsubscribe([FromBody] PushEndpointDTO dto)
    {
        await _db.PushDevices.Where(e => e.Endpoint == dto.Endpoint).ExecuteDeleteAsync();
        return Ok();
    }

    /// <summary>The user has seen the notification (opened or dismissed it): allow further notifications for the list.</summary>
    [HttpPost("api/v1/push/ack")]
    [EnableRateLimiting(Constants.RATELIMIT_POLICY)]
    public async Task<IActionResult> Ack([FromBody] PushAckDTO dto)
    {
        await _db.ListSubscriptions
            .Where(e => e.Device.Endpoint == dto.Endpoint)
            .Where(e => dto.ListKey == null || e.ListKey == dto.ListKey)
            .ExecuteUpdateAsync(s => s.SetProperty(e => e.NotifiedAt, (DateTime?)null));
        return Ok();
    }
}
