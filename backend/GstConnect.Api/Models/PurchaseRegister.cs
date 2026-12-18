using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace GstConnect.Api.Models;

public class PurchaseRegister
{
    public int Id { get; set; }

    [Required]
    public int BusinessId { get; set; }

    [JsonIgnore]
    public Business? Business { get; set; }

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

    [Required]
    [MaxLength(7)]
    public string InvoicePeriod { get; set; } = string.Empty;

    [Required]
    [MaxLength(7)]
    public string PurchaseRegisterPeriod { get; set; } = string.Empty;

    [MaxLength(7)]
    public string? Gstr2bPeriod { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal TaxableValue { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal Igst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal Cgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal Sgst { get; set; }

    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
}
