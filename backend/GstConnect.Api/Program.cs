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


app.MapGet("/api/businesses/{businessId:int}/gstr2b", async (
    int businessId,
    string? period,
    string? financialYear,
    AppDbContext db) =>
{
    var query = db.Gstr2bEntries
        .Where(g => g.BusinessId == businessId);

    if (!string.IsNullOrWhiteSpace(period))
        query = query.Where(g => g.Gstr2bPeriod == period.Trim());

    if (!string.IsNullOrWhiteSpace(financialYear))
        query = query.Where(g => g.FinancialYear == financialYear.Trim());

    var entries = await query
        .OrderByDescending(g => g.InvoiceDate)
        .ThenBy(g => g.InvoiceNumber)
        .ToListAsync();

    return Results.Ok(entries);
});

app.MapPost("/api/businesses/{businessId:int}/gstr2b", async (
    int businessId,
    Gstr2bEntry entry,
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

    if (string.IsNullOrWhiteSpace(entry.Gstr2bPeriod))
        entry.Gstr2bPeriod = entry.InvoicePeriod;

    entry.ItcAvailability = string.IsNullOrWhiteSpace(entry.ItcAvailability)
        ? "Yes"
        : entry.ItcAvailability.Trim();

    var exists = await db.Gstr2bEntries.AnyAsync(g =>
        g.BusinessId == entry.BusinessId &&
        g.SupplierGstin == entry.SupplierGstin &&
        g.InvoiceNumber == entry.InvoiceNumber &&
        g.FinancialYear == entry.FinancialYear);

    if (exists)
        return Results.Conflict("This invoice already exists in GSTR-2B for the financial year.");

    db.Gstr2bEntries.Add(entry);
    await db.SaveChangesAsync();

    return Results.Created(
        $"/api/businesses/{businessId}/gstr2b/{entry.Id}",
        entry
    );
});

app.MapPost("/api/businesses/{businessId:int}/gstr2b/bulk", async (
    int businessId,
    List<Gstr2bEntry> entries,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    if (entries is null || entries.Count == 0)
        return Results.BadRequest("No GSTR-2B entries were provided.");

    var existingList = await db.Gstr2bEntries
        .Where(g => g.BusinessId == businessId)
        .ToListAsync();

    var existingByKey = new Dictionary<string, Gstr2bEntry>(StringComparer.OrdinalIgnoreCase);
    foreach (var row in existingList)
    {
        var k = $"{row.SupplierGstin}|{row.InvoiceNumber}|{row.FinancialYear}";
        existingByKey[k] = row;
    }

    var insertedByKey = new Dictionary<string, Gstr2bEntry>(StringComparer.OrdinalIgnoreCase);
    var updatedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    var errors = new List<object>();

    for (var i = 0; i < entries.Count; i++)
    {
        var rowNumber = i + 2;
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

        if (string.IsNullOrWhiteSpace(entry.Gstr2bPeriod))
            entry.Gstr2bPeriod = entry.InvoicePeriod;

        entry.ItcAvailability = string.IsNullOrWhiteSpace(entry.ItcAvailability)
            ? "Yes"
            : entry.ItcAvailability.Trim();

        var key = $"{entry.SupplierGstin}|{entry.InvoiceNumber}|{entry.FinancialYear}";

        if (existingByKey.TryGetValue(key, out var existing))
        {
            existing.SupplierName = entry.SupplierName ?? existing.SupplierName;
            existing.InvoiceDate = entry.InvoiceDate;
            existing.InvoicePeriod = entry.InvoicePeriod;
            existing.Gstr2bPeriod = entry.Gstr2bPeriod;
            existing.TaxableValue = entry.TaxableValue;
            existing.Igst = entry.Igst;
            existing.Cgst = entry.Cgst;
            existing.Sgst = entry.Sgst;
            existing.ItcAvailability = entry.ItcAvailability;
            updatedKeys.Add(key);
        }
        else if (insertedByKey.TryGetValue(key, out var pending))
        {
            pending.SupplierName = entry.SupplierName ?? pending.SupplierName;
            pending.InvoiceDate = entry.InvoiceDate;
            pending.InvoicePeriod = entry.InvoicePeriod;
            pending.Gstr2bPeriod = entry.Gstr2bPeriod;
            pending.TaxableValue = entry.TaxableValue;
            pending.Igst = entry.Igst;
            pending.Cgst = entry.Cgst;
            pending.Sgst = entry.Sgst;
            pending.ItcAvailability = entry.ItcAvailability;
        }
        else
        {
            insertedByKey[key] = entry;
            db.Gstr2bEntries.Add(entry);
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


app.MapGet("/api/businesses/{businessId:int}/reconciliation", async (
    int businessId,
    string? financialYear,
    string? period,
    decimal? tolerance,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    var tol = tolerance.HasValue && tolerance.Value >= 0 ? tolerance.Value : 1.00m;

    var prQuery = db.PurchaseRegisters.Where(p => p.BusinessId == businessId);
    var g2bQuery = db.Gstr2bEntries.Where(g => g.BusinessId == businessId);

    if (!string.IsNullOrWhiteSpace(financialYear))
    {
        var fy = financialYear.Trim();
        prQuery = prQuery.Where(p => p.FinancialYear == fy);
        g2bQuery = g2bQuery.Where(g => g.FinancialYear == fy);
    }

    if (!string.IsNullOrWhiteSpace(period))
    {
        var per = period.Trim();
        prQuery = prQuery.Where(p => p.PurchaseRegisterPeriod == per);
        g2bQuery = g2bQuery.Where(g => g.Gstr2bPeriod == per);
    }

    var prList = await prQuery.ToListAsync();
    var g2bList = await g2bQuery.ToListAsync();

    var prMap = new Dictionary<string, PurchaseRegister>(StringComparer.OrdinalIgnoreCase);
    foreach (var pr in prList)
    {
        var key = $"{pr.SupplierGstin}|{pr.InvoiceNumber}|{pr.FinancialYear}";
        prMap[key] = pr;
    }

    var g2bMap = new Dictionary<string, Gstr2bEntry>(StringComparer.OrdinalIgnoreCase);
    foreach (var g in g2bList)
    {
        var key = $"{g.SupplierGstin}|{g.InvoiceNumber}|{g.FinancialYear}";
        g2bMap[key] = g;
    }

    var allKeys = new HashSet<string>(prMap.Keys, StringComparer.OrdinalIgnoreCase);
    allKeys.UnionWith(g2bMap.Keys);

    var items = new List<object>();
    int matched = 0, mismatched = 0, missingInGstr2b = 0, missingInPurchaseRegister = 0;
    decimal prTotalTaxable = 0m, gstr2bTotalTaxable = 0m, prTotalTax = 0m, gstr2bTotalTax = 0m;

    foreach (var key in allKeys)
    {
        prMap.TryGetValue(key, out var pr);
        g2bMap.TryGetValue(key, out var g2b);

        var prTax = pr is not null ? pr.Igst + pr.Cgst + pr.Sgst : 0m;
        var g2bTax = g2b is not null ? g2b.Igst + g2b.Cgst + g2b.Sgst : 0m;

        if (pr is not null)
        {
            prTotalTaxable += pr.TaxableValue;
            prTotalTax += prTax;
        }
        if (g2b is not null)
        {
            gstr2bTotalTaxable += g2b.TaxableValue;
            gstr2bTotalTax += g2bTax;
        }

        string status;
        var differences = new List<string>();

        if (pr is not null && g2b is not null)
        {
            if (Math.Abs(pr.TaxableValue - g2b.TaxableValue) > tol)
                differences.Add($"Taxable diff: {pr.TaxableValue - g2b.TaxableValue:+0.00;-0.00;0.00}");
            if (Math.Abs(pr.Igst - g2b.Igst) > tol)
                differences.Add($"IGST diff: {pr.Igst - g2b.Igst:+0.00;-0.00;0.00}");
            if (Math.Abs(pr.Cgst - g2b.Cgst) > tol)
                differences.Add($"CGST diff: {pr.Cgst - g2b.Cgst:+0.00;-0.00;0.00}");
            if (Math.Abs(pr.Sgst - g2b.Sgst) > tol)
                differences.Add($"SGST diff: {pr.Sgst - g2b.Sgst:+0.00;-0.00;0.00}");
            if (pr.InvoiceDate != g2b.InvoiceDate)
                differences.Add($"Date diff ({pr.InvoiceDate:yyyy-MM-dd} vs {g2b.InvoiceDate:yyyy-MM-dd})");

            if (differences.Count == 0)
            {
                status = "Matched";
                matched++;
            }
            else
            {
                status = "Mismatched";
                mismatched++;
            }
        }
        else if (pr is not null)
        {
            status = "Missing in GSTR-2B";
            differences.Add("Not reported in GSTR-2B");
            missingInGstr2b++;
        }
        else
        {
            status = "Missing in Purchase Register";
            differences.Add("Not booked in Purchase Register");
            missingInPurchaseRegister++;
        }

        items.Add(new
        {
            key,
            status,
            supplierName = pr?.SupplierName ?? g2b?.SupplierName ?? "",
            supplierGstin = pr?.SupplierGstin ?? g2b?.SupplierGstin ?? "",
            invoiceNumber = pr?.InvoiceNumber ?? g2b?.InvoiceNumber ?? "",
            financialYear = pr?.FinancialYear ?? g2b?.FinancialYear ?? "",
            prInvoiceDate = pr?.InvoiceDate,
            gstr2bInvoiceDate = g2b?.InvoiceDate,
            purchaseRegisterPeriod = pr?.PurchaseRegisterPeriod,
            gstr2bPeriod = g2b?.Gstr2bPeriod ?? pr?.Gstr2bPeriod,
            itcAvailability = g2b?.ItcAvailability,
            prTaxableValue = pr?.TaxableValue ?? 0m,
            gstr2bTaxableValue = g2b?.TaxableValue ?? 0m,
            prIgst = pr?.Igst ?? 0m,
            gstr2bIgst = g2b?.Igst ?? 0m,
            prCgst = pr?.Cgst ?? 0m,
            gstr2bCgst = g2b?.Cgst ?? 0m,
            prSgst = pr?.Sgst ?? 0m,
            gstr2bSgst = g2b?.Sgst ?? 0m,
            prTotalTax = prTax,
            gstr2bTotalTax = g2bTax,
            taxDifference = prTax - g2bTax,
            differences
        });
    }

    var total = allKeys.Count;
    var matchRate = total > 0 ? Math.Round((decimal)matched * 100m / total, 1) : 0m;

    return Results.Ok(new
    {
        tolerance = tol,
        summary = new
        {
            total,
            matched,
            mismatched,
            missingInGstr2b,
            missingInPurchaseRegister,
            matchRate,
            prTotalTaxable,
            gstr2bTotalTaxable,
            prTotalTax,
            gstr2bTotalTax,
            taxDifference = prTotalTax - gstr2bTotalTax
        },
        items
    });
});

app.Run();
