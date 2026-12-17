using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace GstConnect.Api.Models;

public class GstReturnItem
{
    public int Id { get; set; }

    [Required]
    public int GstReturnId { get; set; }

    [JsonIgnore]
    public GstReturn? GstReturn { get; set; }

    [Required]
    public int BusinessId { get; set; }

    [Required]
    public int PurchaseRegisterId { get; set; }

    [JsonIgnore]
    public PurchaseRegister? PurchaseRegister { get; set; }

    [Required]
    public int Gstr2bEntryId { get; set; }

    [JsonIgnore]
    public Gstr2bEntry? Gstr2bEntry { get; set; }

    [MaxLength(200)]
    public string? SupplierName { get; set; }

    [Required]
    [StringLength(15, MinimumLength = 15)]
    public string SupplierGstin { get; set; } = string.Empty;

    [Required]
    [MaxLength(50)]
    public string InvoiceNumber { get; set; } = string.Empty;

    [Required]
    public DateOnly InvoiceDate { get; set; }

    [Required]
    [MaxLength(7)]
    public string FinancialYear { get; set; } = string.Empty;

    [Column(TypeName = "numeric(18,2)")]
    public decimal ClaimedTaxableValue { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal ClaimedIgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal ClaimedCgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal ClaimedSgst { get; set; }

    [Required]
    [MaxLength(30)]
    public string MatchStatus { get; set; } = "Matched";

    [Required]
    [MaxLength(20)]
    public string ClaimAction { get; set; } = "Claimed";
}
