using System.ComponentModel.DataAnnotations;
using System.ComponentModel.DataAnnotations.Schema;
using System.Text.Json.Serialization;

namespace GstConnect.Api.Models;

public class GstReturnSalesItem
{
    public int Id { get; set; }

    [Required]
    public int GstReturnId { get; set; }

    [JsonIgnore]
    public GstReturn? GstReturn { get; set; }

    [Required]
    public int BusinessId { get; set; }

    [Required]
    public int SalesInvoiceId { get; set; }

    [JsonIgnore]
    public SalesInvoice? SalesInvoice { get; set; }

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

    [Column(TypeName = "numeric(18,2)")]
    public decimal TaxableValue { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal Igst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal Cgst { get; set; }

    [Column(TypeName = "numeric(18,2)")]
    public decimal Sgst { get; set; }
}
