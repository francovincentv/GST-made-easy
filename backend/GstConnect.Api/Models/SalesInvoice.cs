using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace GstConnect.Api.Models;

public class SalesInvoice
{
    public int Id { get; set; }

    [Required]
    public int BusinessId { get; set; }

    [JsonIgnore]
    public Business? Business { get; set; }

    [Required]
    [MaxLength(200)]
    public string CustomerName { get; set; } = string.Empty;

    [MaxLength(15)]
    public string? CustomerGstin { get; set; }

    [Required]
    [MaxLength(10)]
    public string SupplyType { get; set; } = "B2C";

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

    [MaxLength(100)]
    public string? PlaceOfSupply { get; set; }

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
