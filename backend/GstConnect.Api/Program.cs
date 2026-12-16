using GstConnect.Api.Data;
using GstConnect.Api.Models;
using Microsoft.EntityFrameworkCore;

var builder = WebApplication.CreateBuilder(args);

builder.Services.AddOpenApi();

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(
        builder.Configuration.GetConnectionString("DefaultConnection")
    )
);

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.MapGet("/", () => "GST Connect API is running!");

app.MapGet("/db-check", async (AppDbContext db) =>
{
    var canConnect = await db.Database.CanConnectAsync();

    return canConnect
        ? Results.Ok("Successfully connected to PostgreSQL!")
        : Results.Problem("Could not connect to PostgreSQL.");
});

app.MapPost("/api/businesses", async (
    Business business,
    AppDbContext db) =>
{
    if (string.IsNullOrWhiteSpace(business.BusinessName))
        return Results.BadRequest("Business name is required.");

    business.GSTIN = (business.GSTIN ?? string.Empty).Trim().ToUpperInvariant();
    business.PAN = (business.PAN ?? string.Empty).Trim().ToUpperInvariant();

    if (business.GSTIN.Length != 15)
        return Results.BadRequest("GSTIN must contain exactly 15 characters.");

    if (business.PAN.Length != 10)
        return Results.BadRequest("PAN must contain exactly 10 characters.");

    if (await db.Businesses.AnyAsync(b => b.GSTIN == business.GSTIN))
        return Results.Conflict("This GSTIN is already registered.");

    db.Businesses.Add(business);
    await db.SaveChangesAsync();

    return Results.Created(
        $"/api/businesses/{business.Id}",
        business
    );
});

app.MapGet("/api/businesses", async (AppDbContext db) =>
{
    var businesses = await db.Businesses
        .OrderBy(b => b.BusinessName)
        .ToListAsync();

    return Results.Ok(businesses);
});

app.MapGet("/api/businesses/{businessId:int}/purchase-register", async (
    int businessId,
    string? period,
    string? financialYear,
    AppDbContext db) =>
{
    var query = db.PurchaseRegisters
        .Where(p => p.BusinessId == businessId);

    if (!string.IsNullOrWhiteSpace(period))
        query = query.Where(p => p.PurchaseRegisterPeriod == period.Trim());

    if (!string.IsNullOrWhiteSpace(financialYear))
        query = query.Where(p => p.FinancialYear == financialYear.Trim());

    var entries = await query
        .OrderByDescending(p => p.InvoiceDate)
        .ThenBy(p => p.InvoiceNumber)
        .ToListAsync();

    return Results.Ok(entries);
});

app.MapPost("/api/businesses/{businessId:int}/purchase-register", async (
    int businessId,
    PurchaseRegister entry,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    entry.BusinessId = businessId;
    entry.SupplierName = string.IsNullOrWhiteSpace(entry.SupplierName)
        ? null
        : entry.SupplierName.Trim();
    entry.SupplierGstin = (entry.SupplierGstin ?? string.Empty).Trim().ToUpperInvariant();
    entry.InvoiceNumber = (entry.InvoiceNumber ?? string.Empty).Trim();

    if (entry.SupplierGstin.Length != 15)
        return Results.BadRequest("Supplier GSTIN must contain exactly 15 characters.");

    if (string.IsNullOrWhiteSpace(entry.InvoiceNumber))
        return Results.BadRequest("Invoice number is required.");

    if (entry.InvoiceDate == default)
        return Results.BadRequest("Invoice date is required.");

    if (string.IsNullOrWhiteSpace(entry.InvoicePeriod))
        entry.InvoicePeriod = entry.InvoiceDate.ToString("yyyy-MM");

    if (string.IsNullOrWhiteSpace(entry.FinancialYear))
    {
        var startYear = entry.InvoiceDate.Month >= 4
            ? entry.InvoiceDate.Year
            : entry.InvoiceDate.Year - 1;
        entry.FinancialYear = $"{startYear}-{(startYear + 1) % 100:D2}";
    }

    if (string.IsNullOrWhiteSpace(entry.PurchaseRegisterPeriod))
        entry.PurchaseRegisterPeriod = entry.InvoicePeriod;

    entry.Gstr2bPeriod = string.IsNullOrWhiteSpace(entry.Gstr2bPeriod)
        ? null
        : entry.Gstr2bPeriod.Trim();

    var exists = await db.PurchaseRegisters.AnyAsync(p =>
        p.BusinessId == entry.BusinessId &&
        p.SupplierGstin == entry.SupplierGstin &&
        p.InvoiceNumber == entry.InvoiceNumber &&
        p.FinancialYear == entry.FinancialYear);

    if (exists)
        return Results.Conflict("This invoice already exists in the purchase register for the financial year.");

    db.PurchaseRegisters.Add(entry);
    await db.SaveChangesAsync();

    return Results.Created(
        $"/api/businesses/{businessId}/purchase-register/{entry.Id}",
        entry
    );
});

app.MapPost("/api/businesses/{businessId:int}/purchase-register/bulk", async (
    int businessId,
    List<PurchaseRegister> entries,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    if (entries is null || entries.Count == 0)
        return Results.BadRequest("No purchase register entries were provided.");

    var existingList = await db.PurchaseRegisters
        .Where(p => p.BusinessId == businessId)
        .ToListAsync();

    var existingByKey = new Dictionary<string, PurchaseRegister>(StringComparer.OrdinalIgnoreCase);
    foreach (var row in existingList)
    {
        var k = $"{row.SupplierGstin}|{row.InvoiceNumber}|{row.FinancialYear}";
        existingByKey[k] = row;
    }

    var insertedByKey = new Dictionary<string, PurchaseRegister>(StringComparer.OrdinalIgnoreCase);
    var updatedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    var errors = new List<object>();

    for (var i = 0; i < entries.Count; i++)
    {
        var rowNumber = i + 2; // Excel row number (header = row 1)
        var entry = entries[i];

        entry.Id = 0;
        entry.BusinessId = businessId;
        entry.SupplierName = string.IsNullOrWhiteSpace(entry.SupplierName)
            ? null
            : entry.SupplierName.Trim();
        entry.SupplierGstin = (entry.SupplierGstin ?? string.Empty).Trim().ToUpperInvariant();
        entry.InvoiceNumber = (entry.InvoiceNumber ?? string.Empty).Trim();

        if (entry.SupplierGstin.Length != 15)
        {
            errors.Add(new { row = rowNumber, message = "Supplier GSTIN must be 15 characters." });
            continue;
        }

        if (string.IsNullOrWhiteSpace(entry.InvoiceNumber))
        {
            errors.Add(new { row = rowNumber, message = "Invoice Number is required." });
            continue;
        }

        if (entry.InvoiceDate == default)
        {
            errors.Add(new { row = rowNumber, message = "Invoice Date is invalid or missing." });
            continue;
        }

        if (string.IsNullOrWhiteSpace(entry.InvoicePeriod))
            entry.InvoicePeriod = entry.InvoiceDate.ToString("yyyy-MM");

        if (string.IsNullOrWhiteSpace(entry.FinancialYear))
        {
            var startYear = entry.InvoiceDate.Month >= 4
                ? entry.InvoiceDate.Year
                : entry.InvoiceDate.Year - 1;
            entry.FinancialYear = $"{startYear}-{(startYear + 1) % 100:D2}";
        }

        if (string.IsNullOrWhiteSpace(entry.PurchaseRegisterPeriod))
            entry.PurchaseRegisterPeriod = entry.InvoicePeriod;

        entry.Gstr2bPeriod = string.IsNullOrWhiteSpace(entry.Gstr2bPeriod)
            ? null
            : entry.Gstr2bPeriod.Trim();

        var key = $"{entry.SupplierGstin}|{entry.InvoiceNumber}|{entry.FinancialYear}";

        if (existingByKey.TryGetValue(key, out var existing))
        {
            existing.SupplierName = entry.SupplierName ?? existing.SupplierName;
            existing.InvoiceDate = entry.InvoiceDate;
            existing.InvoicePeriod = entry.InvoicePeriod;
            existing.PurchaseRegisterPeriod = entry.PurchaseRegisterPeriod;
            existing.Gstr2bPeriod = entry.Gstr2bPeriod ?? existing.Gstr2bPeriod;
            existing.TaxableValue = entry.TaxableValue;
            existing.Igst = entry.Igst;
            existing.Cgst = entry.Cgst;
            existing.Sgst = entry.Sgst;
            updatedKeys.Add(key);
        }
        else if (insertedByKey.TryGetValue(key, out var pending))
        {
            pending.SupplierName = entry.SupplierName ?? pending.SupplierName;
            pending.InvoiceDate = entry.InvoiceDate;
            pending.InvoicePeriod = entry.InvoicePeriod;
            pending.PurchaseRegisterPeriod = entry.PurchaseRegisterPeriod;
            pending.Gstr2bPeriod = entry.Gstr2bPeriod ?? pending.Gstr2bPeriod;
            pending.TaxableValue = entry.TaxableValue;
            pending.Igst = entry.Igst;
            pending.Cgst = entry.Cgst;
            pending.Sgst = entry.Sgst;
        }
        else
        {
            insertedByKey[key] = entry;
            db.PurchaseRegisters.Add(entry);
        }
    }

    if (insertedByKey.Count > 0 || updatedKeys.Count > 0)
    {
        await db.SaveChangesAsync();
    }

    return Results.Ok(new
    {
        inserted = insertedByKey.Count,
        updated = updatedKeys.Count,
        skipped = errors.Count,
        errors
    });
});

app.Run();
