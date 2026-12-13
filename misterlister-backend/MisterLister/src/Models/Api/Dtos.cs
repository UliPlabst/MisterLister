using MisterLister.Models.Database;

#nullable disable

namespace MisterLister.Models.Api;

public class PushSubscriptionDTO
{
    public string Endpoint { get; set; }
    public string P256dh { get; set; }
    public string Auth { get; set; }
    public List<Guid> ListKeys { get; set; } = [];
}

public class PushEndpointDTO
{
    public string Endpoint { get; set; }
}

public class PushAckDTO
{
    public string Endpoint { get; set; }
    public Guid? ListKey { get; set; }
}

public class SaveListDTO
{
    public CheckList? New { get; set; }
    public CheckList? Old { get; set; }
}