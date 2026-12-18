using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace GstConnect.Api.Models;

public class GstReturn
{
    public int Id { get; set; }

    [Required]
    public int BusinessId { get; set; }

    [JsonIgnore]
    public Business? Business { get; set; }

    [Required]
    [MaxLength(20)]
    public string ReturnType { get; set; } = "GSTR-3B";

    [Required]
    [MaxLength(7)]
    public string ReturnPeriod { get; set; } = string.Empty;

    [Required]
    [MaxLength(7)]
    public string FinancialYear { get; set; } = string.Empty;

    [Required]
    [MaxLength(20)]
    public string Status { get; set; } = "Draft";

    public int MatchedInvoiceCount { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal EligibleTaxableValue { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal EligibleIgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal EligibleCgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal EligibleSgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal OutwardTaxableValue { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal OutwardIgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal OutwardCgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal OutwardSgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal NetIgstPayable { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal NetCgstPayable { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal NetSgstPayable { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LockedAt { get; set; }
    public DateTime? FiledAt { get; set; }

    public List<GstReturnItem> Items { get; set; } = new();
    public List<GstReturnSalesItem> SalesItems { get; set; } = new();
}
