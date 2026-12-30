using System.ComponentModel.DataAnnotations;

namespace GstConnect.Api.Models;

public static class BusinessRoles
{
    public const string Owner = "Owner";
    public const string Accountant = "Accountant";
    public const string Viewer = "Viewer";
}

public class BusinessUser
{
    public int BusinessId { get; set; }
    public Business? Business { get; set; }

    [MaxLength(15)]
    public string UserId { get; set; } = string.Empty;
    public ZiraUser? User { get; set; }

    [Required]
    [MaxLength(20)]
    public string Role { get; set; } = BusinessRoles.Viewer;

    [MaxLength(15)]
    public string? AddedByUserId { get; set; }

    public DateTime AddedAt { get; set; } = DateTime.UtcNow;
}
