using System.ComponentModel.DataAnnotations;

namespace GstConnect.Api.Models;

public class Business
{
    public int Id { get; set; }

    [Required]
    [MaxLength(200)]
    public string BusinessName { get; set; } = string.Empty;

    [Required]
    [StringLength(15, MinimumLength = 15)]
    public string GSTIN { get; set; } = string.Empty;

    [Required]
    [StringLength(10, MinimumLength = 10)]
    public string PAN { get; set; } = string.Empty;

    [MaxLength(200)]
    public string? Email { get; set; }

    [MaxLength(20)]
    public string? Phone { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}