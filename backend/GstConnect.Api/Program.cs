using GstConnect.Api.Auth;
using GstConnect.Api.Data;
using GstConnect.Api.Models;
using Microsoft.AspNetCore.DataProtection;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.WebUtilities;
using Microsoft.EntityFrameworkCore;
using Npgsql;

static string ResolveStaticWebRoot(string contentRoot)
{
    var candidates = new[]
    {
        Path.GetFullPath(Path.Combine(contentRoot, "wwwroot")),
        Path.GetFullPath(Path.Combine(contentRoot, "..", "..", "gst-app", "dist")),
        Path.GetFullPath(Path.Combine(Directory.GetCurrentDirectory(), "gst-app", "dist")),
        Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "wwwroot")),
        Path.GetFullPath(Path.Combine(AppContext.BaseDirectory, "..", "..", "..", "..", "..", "gst-app", "dist")),
    };

    foreach (var candidate in candidates)
    {
        if (Directory.Exists(candidate) && File.Exists(Path.Combine(candidate, "index.html")))
        {
            return candidate;
        }
    }

    return Path.GetFullPath(Path.Combine(contentRoot, "..", "..", "gst-app", "dist"));
}

static string ResolveConnectionString(IConfiguration configuration)
{
    var databaseUrl = Environment.GetEnvironmentVariable("DATABASE_URL");
    if (!string.IsNullOrWhiteSpace(databaseUrl))
    {
        var trimmed = databaseUrl.Trim();
        if (trimmed.StartsWith("postgres://", StringComparison.OrdinalIgnoreCase) ||
            trimmed.StartsWith("postgresql://", StringComparison.OrdinalIgnoreCase))
        {
            var uri = new Uri(trimmed);
            var userInfoParts = uri.UserInfo.Split(':', 2);
            var username = userInfoParts.Length > 0 ? Uri.UnescapeDataString(userInfoParts[0]) : string.Empty;
            var password = userInfoParts.Length > 1 ? Uri.UnescapeDataString(userInfoParts[1]) : string.Empty;

            var csb = new NpgsqlConnectionStringBuilder
            {
                Host = uri.Host,
                Port = uri.Port > 0 ? uri.Port : 5432,
                Database = uri.AbsolutePath.TrimStart('/'),
                Username = username,
                Password = password,
            };

            if (!string.IsNullOrEmpty(uri.Query))
            {
                var query = QueryHelpers.ParseQuery(uri.Query);
                if (query.TryGetValue("sslmode", out var sslModeValues))
                {
                    var mode = sslModeValues.ToString().Trim().ToLowerInvariant();
                    csb.SslMode = mode switch
                    {
                        "disable" => SslMode.Disable,
                        "allow" => SslMode.Allow,
                        "prefer" => SslMode.Prefer,
                        "require" => SslMode.Require,
                        "verify-ca" => SslMode.VerifyCA,
                        "verify-full" => SslMode.VerifyFull,
                        _ => csb.SslMode,
                    };
                }
            }

            return csb.ConnectionString;
        }

        return trimmed;
    }

    return configuration.GetConnectionString("DefaultConnection")
        ?? throw new InvalidOperationException("No PostgreSQL connection string configured. Set DATABASE_URL or ConnectionStrings:DefaultConnection.");
}

var webRootPath = ResolveStaticWebRoot(Directory.GetCurrentDirectory());
var builder = WebApplication.CreateBuilder(new WebApplicationOptions
{
    Args = args,
    WebRootPath = webRootPath,
});

var port = Environment.GetEnvironmentVariable("PORT");
if (string.IsNullOrWhiteSpace(port))
{
    port = "5000";
}
builder.WebHost.UseUrls($"http://0.0.0.0:{port}");

builder.Services.AddOpenApi();

var connectionString = ResolveConnectionString(builder.Configuration);
builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseNpgsql(connectionString)
);

builder.Services.AddDataProtection()
    .SetApplicationName("Zira")
    .PersistKeysToDbContext<AppDbContext>();

builder.Services.AddIdentityCore<ZiraUser>(options =>
    {
        options.User.RequireUniqueEmail = true;
        options.Password.RequiredLength = 10;
        options.Password.RequireDigit = false;
        options.Password.RequireLowercase = false;
        options.Password.RequireUppercase = false;
        options.Password.RequireNonAlphanumeric = false;
        options.Lockout.MaxFailedAccessAttempts = 5;
        options.Lockout.DefaultLockoutTimeSpan = TimeSpan.FromMinutes(5);
    })
    .AddEntityFrameworkStores<AppDbContext>()
    .AddSignInManager();

builder.Services.AddAuthentication(IdentityConstants.ApplicationScheme)
    .AddIdentityCookies();

builder.Services.ConfigureApplicationCookie(options =>
{
    options.Cookie.Name = "zira.auth";
    options.Cookie.HttpOnly = true;
    // None + Partitioned lets sign-in work inside an embedded preview frame.
    // UseCrossSiteGuard covers the cross-site requests this would otherwise allow.
    options.Cookie.SecurePolicy = CookieSecurePolicy.Always;
    options.Cookie.SameSite = SameSiteMode.None;
    options.Cookie.Extensions.Add("Partitioned");
    options.ExpireTimeSpan = TimeSpan.FromHours(8);
    options.SlidingExpiration = true;
    options.Events.OnRedirectToLogin = context =>
    {
        context.Response.StatusCode = StatusCodes.Status401Unauthorized;
        return Task.CompletedTask;
    };
    options.Events.OnRedirectToAccessDenied = context =>
    {
        context.Response.StatusCode = StatusCodes.Status403Forbidden;
        return Task.CompletedTask;
    };
});

var app = builder.Build();

using (var scope = app.Services.CreateScope())
{
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    db.Database.Migrate();
}

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
}

app.UseDefaultFiles();
app.UseStaticFiles();

app.UseCrossSiteGuard();
app.UseAuthentication();
app.UseBusinessAccess();
app.MapAccountEndpoints();

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));

app.MapGet("/db-check", async (AppDbContext db) =>
{
    var canConnect = await db.Database.CanConnectAsync();

    return canConnect
        ? Results.Ok("Successfully connected to PostgreSQL!")
        : Results.Problem("Could not connect to PostgreSQL.");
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

    var lockedPrInfo = await db.GstReturnItems
        .Where(i => i.BusinessId == businessId && (i.GstReturn!.Status == "Locked" || i.GstReturn.Status == "Filed"))
        .Select(i => new { i.PurchaseRegisterId, i.GstReturn!.Status, i.GstReturn.ReturnPeriod })
        .ToDictionaryAsync(x => x.PurchaseRegisterId, x => $"{x.Status} GSTR-3B for {x.ReturnPeriod}");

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
            if (lockedPrInfo.TryGetValue(existing.Id, out var lockReason))
            {
                errors.Add(new { row = rowNumber, message = $"Invoice {entry.InvoiceNumber} is locked in {lockReason} and cannot be overwritten." });
                continue;
            }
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

    var locked2bRows = await db.GstReturnItems
        .Where(i => i.BusinessId == businessId && (i.GstReturn!.Status == "Locked" || i.GstReturn.Status == "Filed"))
        .Select(i => new { i.Gstr2bEntryId, i.GstReturn!.Status, i.GstReturn.ReturnPeriod })
        .ToListAsync();
    var locked2bInfo = new Dictionary<int, string>();
    foreach (var l in locked2bRows)
        locked2bInfo[l.Gstr2bEntryId] = $"{l.Status} GSTR-3B for {l.ReturnPeriod}";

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
            if (locked2bInfo.TryGetValue(existing.Id, out var lockReason))
            {
                errors.Add(new { row = rowNumber, message = $"GSTR-2B invoice {entry.InvoiceNumber} is locked in {lockReason} and cannot be overwritten." });
                continue;
            }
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
    bool? includeLocked,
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

    var showLocked = includeLocked ?? false;
    var prList = await prQuery.ToListAsync();
    var g2bList = await g2bQuery.ToListAsync();

    var lockedReturnItems = await db.GstReturnItems
        .Where(i => i.BusinessId == businessId && (i.GstReturn!.Status == "Locked" || i.GstReturn.Status == "Filed"))
        .Select(i => new { i.PurchaseRegisterId, i.Gstr2bEntryId, i.GstReturn!.Status, i.GstReturn.ReturnPeriod, i.GstReturn.ReturnType })
        .ToListAsync();

    var lockedByPrId = new Dictionary<int, object>();
    var lockedBy2bId = new Dictionary<int, object>();
    foreach (var li in lockedReturnItems)
    {
        var info = new { status = li.Status, returnPeriod = li.ReturnPeriod, returnType = li.ReturnType };
        lockedByPrId[li.PurchaseRegisterId] = info;
        lockedBy2bId[li.Gstr2bEntryId] = info;
    }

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
    int matched = 0, mismatched = 0, missingInGstr2b = 0, missingInPurchaseRegister = 0, lockedCount = 0;
    decimal prTotalTaxable = 0m, gstr2bTotalTaxable = 0m, prTotalTax = 0m, gstr2bTotalTax = 0m;

    foreach (var key in allKeys)
    {
        prMap.TryGetValue(key, out var pr);
        g2bMap.TryGetValue(key, out var g2b);

        object? claimInfo = null;
        if (pr is not null && lockedByPrId.TryGetValue(pr.Id, out var prLock))
            claimInfo = prLock;
        else if (g2b is not null && lockedBy2bId.TryGetValue(g2b.Id, out var g2bLock))
            claimInfo = g2bLock;

        if (claimInfo is not null)
        {
            lockedCount++;
            if (!showLocked)
                continue;
        }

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
            differences,
            claimInfo
        });
    }

    var total = items.Count;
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
            lockedCount,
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


static void RecalculateNetPayable(GstReturn ret)
{
    // Indian GST set-off: IGST credit offsets IGST first, then CGST, then SGST
    var igstCredit = ret.EligibleIgst;
    var cgstCredit = ret.EligibleCgst;
    var sgstCredit = ret.EligibleSgst;

    var remIgstOut = ret.OutwardIgst;
    var remCgstOut = ret.OutwardCgst;
    var remSgstOut = ret.OutwardSgst;

    var igstOnIgst = Math.Min(igstCredit, remIgstOut);
    igstCredit -= igstOnIgst;
    remIgstOut -= igstOnIgst;

    var igstOnCgst = Math.Min(igstCredit, remCgstOut);
    igstCredit -= igstOnCgst;
    remCgstOut -= igstOnCgst;

    var igstOnSgst = Math.Min(igstCredit, remSgstOut);
    igstCredit -= igstOnSgst;
    remSgstOut -= igstOnSgst;

    var cgstOnCgst = Math.Min(cgstCredit, remCgstOut);
    cgstCredit -= cgstOnCgst;
    remCgstOut -= cgstOnCgst;

    var cgstOnIgst = Math.Min(cgstCredit, remIgstOut);
    cgstCredit -= cgstOnIgst;
    remIgstOut -= cgstOnIgst;

    var sgstOnSgst = Math.Min(sgstCredit, remSgstOut);
    sgstCredit -= sgstOnSgst;
    remSgstOut -= sgstOnSgst;

    var sgstOnIgst = Math.Min(sgstCredit, remIgstOut);
    sgstCredit -= sgstOnIgst;
    remIgstOut -= sgstOnIgst;

    ret.NetIgstPayable = Math.Max(0m, remIgstOut);
    ret.NetCgstPayable = Math.Max(0m, remCgstOut);
    ret.NetSgstPayable = Math.Max(0m, remSgstOut);
}

static string DeriveFinancialYearFromPeriod(string period)
{
    var parts = period.Split('-');
    if (parts.Length == 2 && int.TryParse(parts[0], out var year) && int.TryParse(parts[1], out var month))
    {
        var startYear = month >= 4 ? year : year - 1;
        return $"{startYear}-{(startYear + 1) % 100:D2}";
    }
    return string.Empty;
}

app.MapGet("/api/businesses/{businessId:int}/gst-returns", async (
    int businessId,
    AppDbContext db) =>
{
    var returns = await db.GstReturns
        .Where(r => r.BusinessId == businessId)
        .OrderByDescending(r => r.ReturnPeriod)
        .ToListAsync();

    return Results.Ok(returns);
});

app.MapGet("/api/businesses/{businessId:int}/gst-returns/{returnId:int}", async (
    int businessId,
    int returnId,
    AppDbContext db) =>
{
    var ret = await db.GstReturns
        .Include(r => r.Items)
        .Include(r => r.SalesItems)
        .FirstOrDefaultAsync(r => r.BusinessId == businessId && r.Id == returnId);

    return ret is null ? Results.NotFound("GST Return not found.") : Results.Ok(ret);
});

app.MapPost("/api/businesses/{businessId:int}/gst-returns/generate", async (
    int businessId,
    GenerateGstReturnRequest req,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    var period = (req.ReturnPeriod ?? string.Empty).Trim();
    if (period.Length != 7 || period[4] != '-')
        return Results.BadRequest("Return period must be in YYYY-MM format (for example, 2026-11).");

    var fy = string.IsNullOrWhiteSpace(req.FinancialYear)
        ? DeriveFinancialYearFromPeriod(period)
        : req.FinancialYear.Trim();

    var tol = req.Tolerance.HasValue && req.Tolerance.Value >= 0 ? req.Tolerance.Value : 1.00m;

    var existingReturn = await db.GstReturns
        .Include(r => r.Items)
        .Include(r => r.SalesItems)
        .FirstOrDefaultAsync(r =>
            r.BusinessId == businessId &&
            r.ReturnType == "GSTR-3B" &&
            r.ReturnPeriod == period);

    if (existingReturn is not null && existingReturn.Status != "Draft")
        return Results.Conflict($"GSTR-3B for {period} is already {existingReturn.Status} and cannot be regenerated.");

    var claimedElsewhereIds = await db.GstReturnItems
        .Where(i => i.BusinessId == businessId && (existingReturn == null || i.GstReturnId != existingReturn.Id))
        .Select(i => i.PurchaseRegisterId)
        .ToHashSetAsync();

    var prList = await db.PurchaseRegisters
        .Where(p => p.BusinessId == businessId && !claimedElsewhereIds.Contains(p.Id))
        .ToListAsync();

    var g2bList = await db.Gstr2bEntries
        .Where(g => g.BusinessId == businessId)
        .ToListAsync();

    var g2bMap = new Dictionary<string, Gstr2bEntry>(StringComparer.OrdinalIgnoreCase);
    foreach (var g in g2bList)
    {
        var key = $"{g.SupplierGstin}|{g.InvoiceNumber}|{g.FinancialYear}";
        g2bMap[key] = g;
    }

    var newItems = new List<GstReturnItem>();
    foreach (var pr in prList)
    {
        // Include invoices up to this return period (or matching the period / FY)
        if (!string.IsNullOrWhiteSpace(fy) && pr.FinancialYear != fy)
            continue;

        var key = $"{pr.SupplierGstin}|{pr.InvoiceNumber}|{pr.FinancialYear}";
        if (!g2bMap.TryGetValue(key, out var g2b))
            continue;

        if (string.Equals(g2b.ItcAvailability, "No", StringComparison.OrdinalIgnoreCase))
            continue;

        var isMatched =
            Math.Abs(pr.TaxableValue - g2b.TaxableValue) <= tol &&
            Math.Abs(pr.Igst - g2b.Igst) <= tol &&
            Math.Abs(pr.Cgst - g2b.Cgst) <= tol &&
            Math.Abs(pr.Sgst - g2b.Sgst) <= tol &&
            pr.InvoiceDate == g2b.InvoiceDate;

        if (!isMatched)
            continue;

        newItems.Add(new GstReturnItem
        {
            BusinessId = businessId,
            PurchaseRegisterId = pr.Id,
            Gstr2bEntryId = g2b.Id,
            SupplierName = pr.SupplierName ?? g2b.SupplierName,
            SupplierGstin = pr.SupplierGstin,
            InvoiceNumber = pr.InvoiceNumber,
            InvoiceDate = pr.InvoiceDate,
            FinancialYear = pr.FinancialYear,
            ClaimedTaxableValue = g2b.TaxableValue,
            ClaimedIgst = g2b.Igst,
            ClaimedCgst = g2b.Cgst,
            ClaimedSgst = g2b.Sgst,
            MatchStatus = "Matched",
            ClaimAction = "Claimed"
        });
    }

    GstReturn target;
    if (existingReturn is not null)
    {
        db.GstReturnItems.RemoveRange(existingReturn.Items);
        db.GstReturnSalesItems.RemoveRange(existingReturn.SalesItems);
        await db.SaveChangesAsync();
        target = existingReturn;
        target.FinancialYear = fy;
    }
    else
    {
        target = new GstReturn
        {
            BusinessId = businessId,
            ReturnType = "GSTR-3B",
            ReturnPeriod = period,
            FinancialYear = fy,
            Status = "Draft"
        };
        db.GstReturns.Add(target);
    }

    target.Items = newItems;
    target.MatchedInvoiceCount = newItems.Count;
    target.EligibleTaxableValue = newItems.Sum(i => i.ClaimedTaxableValue);
    target.EligibleIgst = newItems.Sum(i => i.ClaimedIgst);
    target.EligibleCgst = newItems.Sum(i => i.ClaimedCgst);
    target.EligibleSgst = newItems.Sum(i => i.ClaimedSgst);

    var claimedSalesElsewhereIds = await db.GstReturnSalesItems
        .Where(i => i.BusinessId == businessId && (existingReturn == null || i.GstReturnId != existingReturn.Id))
        .Select(i => i.SalesInvoiceId)
        .ToHashSetAsync();

    var unfiledSales = await db.SalesInvoices
        .Where(s => s.BusinessId == businessId
            && !claimedSalesElsewhereIds.Contains(s.Id)
            && string.Compare(s.InvoicePeriod, period) <= 0)
        .OrderBy(s => s.InvoiceDate)
        .ThenBy(s => s.InvoiceNumber)
        .ToListAsync();

    var newSalesItems = unfiledSales.Select(s => new GstReturnSalesItem
    {
        BusinessId = businessId,
        SalesInvoiceId = s.Id,
        CustomerName = s.CustomerName,
        CustomerGstin = s.CustomerGstin,
        SupplyType = s.SupplyType,
        InvoiceNumber = s.InvoiceNumber,
        InvoiceDate = s.InvoiceDate,
        FinancialYear = s.FinancialYear,
        InvoicePeriod = s.InvoicePeriod,
        TaxableValue = s.TaxableValue,
        Igst = s.Igst,
        Cgst = s.Cgst,
        Sgst = s.Sgst
    }).ToList();

    target.SalesItems = newSalesItems;
    target.OutwardTaxableValue = req.OutwardTaxableValue ?? newSalesItems.Sum(s => s.TaxableValue);
    target.OutwardIgst = req.OutwardIgst ?? newSalesItems.Sum(s => s.Igst);
    target.OutwardCgst = req.OutwardCgst ?? newSalesItems.Sum(s => s.Cgst);
    target.OutwardSgst = req.OutwardSgst ?? newSalesItems.Sum(s => s.Sgst);

    RecalculateNetPayable(target);
    await db.SaveChangesAsync();

    return Results.Ok(target);
});

app.MapPatch("/api/businesses/{businessId:int}/gst-returns/{returnId:int}", async (
    int businessId,
    int returnId,
    UpdateGstReturnRequest req,
    HttpContext http,
    AppDbContext db) =>
{
    // The role is unset for companies without an owner.
    var action = req.Action?.Trim().ToLowerInvariant();
    if (action is "unlock" or "file"
        && http.Items[AccessControl.RoleItemKey] is string role && role != BusinessRoles.Owner)
        return Results.Json("Only the company owner can unlock or file returns.", statusCode: StatusCodes.Status403Forbidden);

    var ret = await db.GstReturns
        .Include(r => r.Items)
        .Include(r => r.SalesItems)
        .FirstOrDefaultAsync(r => r.BusinessId == businessId && r.Id == returnId);

    if (ret is null)
        return Results.NotFound("GST Return not found.");

    if (ret.Status == "Filed")
        return Results.Conflict("A filed return is immutable and cannot be modified.");

    if (req.OutwardTaxableValue.HasValue || req.OutwardIgst.HasValue || req.OutwardCgst.HasValue || req.OutwardSgst.HasValue)
    {
        if (ret.Status != "Draft")
            return Results.Conflict("Unlock the return to Draft before editing outward tax values.");

        if (req.OutwardTaxableValue.HasValue) ret.OutwardTaxableValue = Math.Max(0m, req.OutwardTaxableValue.Value);
        if (req.OutwardIgst.HasValue) ret.OutwardIgst = Math.Max(0m, req.OutwardIgst.Value);
        if (req.OutwardCgst.HasValue) ret.OutwardCgst = Math.Max(0m, req.OutwardCgst.Value);
        if (req.OutwardSgst.HasValue) ret.OutwardSgst = Math.Max(0m, req.OutwardSgst.Value);
        RecalculateNetPayable(ret);
    }

    if (!string.IsNullOrWhiteSpace(req.Action))
    {
        switch (req.Action.Trim().ToLowerInvariant())
        {
            case "lock":
                if (ret.Status != "Draft")
                    return Results.BadRequest("Only Draft returns can be locked.");
                ret.Status = "Locked";
                ret.LockedAt = DateTime.UtcNow;
                break;
            case "unlock":
                if (ret.Status != "Locked")
                    return Results.BadRequest("Only Locked returns can be unlocked to Draft.");
                ret.Status = "Draft";
                ret.LockedAt = null;
                break;
            case "file":
                if (ret.Status == "Filed")
                    return Results.BadRequest("Return is already filed.");
                ret.Status = "Filed";
                ret.LockedAt ??= DateTime.UtcNow;
                ret.FiledAt = DateTime.UtcNow;
                break;
            default:
                return Results.BadRequest("Unsupported action. Use lock, unlock, or file.");
        }
    }

    await db.SaveChangesAsync();
    return Results.Ok(ret);
});

app.MapDelete("/api/businesses/{businessId:int}/gst-returns/{returnId:int}", async (
    int businessId,
    int returnId,
    AppDbContext db) =>
{
    var ret = await db.GstReturns
        .FirstOrDefaultAsync(r => r.BusinessId == businessId && r.Id == returnId);

    if (ret is null)
        return Results.NotFound("GST Return not found.");

    if (ret.Status != "Draft")
        return Results.Conflict($"Cannot delete a {ret.Status} return.");

    db.GstReturns.Remove(ret);
    await db.SaveChangesAsync();
    return Results.NoContent();
});


app.MapGet("/api/businesses/{businessId:int}/sales-invoices", async (
    int businessId,
    string? period,
    string? financialYear,
    AppDbContext db) =>
{
    var query = db.SalesInvoices
        .Where(s => s.BusinessId == businessId);

    if (!string.IsNullOrWhiteSpace(period))
        query = query.Where(s => s.InvoicePeriod == period.Trim());

    if (!string.IsNullOrWhiteSpace(financialYear))
        query = query.Where(s => s.FinancialYear == financialYear.Trim());

    var entries = await query
        .OrderByDescending(s => s.InvoiceDate)
        .ThenBy(s => s.InvoiceNumber)
        .ToListAsync();

    return Results.Ok(entries);
});

app.MapPost("/api/businesses/{businessId:int}/sales-invoices", async (
    int businessId,
    SalesInvoice entry,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    entry.BusinessId = businessId;
    entry.CustomerName = (entry.CustomerName ?? string.Empty).Trim();
    entry.CustomerGstin = string.IsNullOrWhiteSpace(entry.CustomerGstin)
        ? null
        : entry.CustomerGstin.Trim().ToUpperInvariant();
    entry.InvoiceNumber = (entry.InvoiceNumber ?? string.Empty).Trim();
    entry.PlaceOfSupply = string.IsNullOrWhiteSpace(entry.PlaceOfSupply)
        ? null
        : entry.PlaceOfSupply.Trim();

    if (string.IsNullOrWhiteSpace(entry.CustomerName))
        return Results.BadRequest("Customer name is required.");

    if (entry.CustomerGstin is not null && entry.CustomerGstin.Length != 15)
        return Results.BadRequest("Customer GSTIN must contain exactly 15 characters when provided.");

    if (string.IsNullOrWhiteSpace(entry.InvoiceNumber))
        return Results.BadRequest("Invoice number is required.");

    if (entry.InvoiceDate == default)
        return Results.BadRequest("Invoice date is required.");

    entry.SupplyType = entry.CustomerGstin is not null ? "B2B" : "B2C";

    if (string.IsNullOrWhiteSpace(entry.InvoicePeriod))
        entry.InvoicePeriod = entry.InvoiceDate.ToString("yyyy-MM");

    if (string.IsNullOrWhiteSpace(entry.FinancialYear))
    {
        var startYear = entry.InvoiceDate.Month >= 4
            ? entry.InvoiceDate.Year
            : entry.InvoiceDate.Year - 1;
        entry.FinancialYear = $"{startYear}-{(startYear + 1) % 100:D2}";
    }

    var exists = await db.SalesInvoices.AnyAsync(s =>
        s.BusinessId == entry.BusinessId &&
        s.InvoiceNumber == entry.InvoiceNumber &&
        s.FinancialYear == entry.FinancialYear);

    if (exists)
        return Results.Conflict("This sales invoice number already exists for the financial year.");

    db.SalesInvoices.Add(entry);
    await db.SaveChangesAsync();

    return Results.Created(
        $"/api/businesses/{businessId}/sales-invoices/{entry.Id}",
        entry
    );
});

app.MapPost("/api/businesses/{businessId:int}/sales-invoices/bulk", async (
    int businessId,
    List<SalesInvoice> entries,
    AppDbContext db) =>
{
    if (!await db.Businesses.AnyAsync(b => b.Id == businessId))
        return Results.NotFound($"Business {businessId} not found.");

    if (entries is null || entries.Count == 0)
        return Results.BadRequest("No sales invoices were provided.");

    var existingList = await db.SalesInvoices
        .Where(s => s.BusinessId == businessId)
        .ToListAsync();

    var lockedSalesInfo = await db.GstReturnSalesItems
        .Where(i => i.BusinessId == businessId && (i.GstReturn!.Status == "Locked" || i.GstReturn.Status == "Filed"))
        .Select(i => new { i.SalesInvoiceId, i.GstReturn!.Status, i.GstReturn.ReturnPeriod })
        .ToDictionaryAsync(x => x.SalesInvoiceId, x => $"{x.Status} GSTR-3B for {x.ReturnPeriod}");

    var existingByKey = new Dictionary<string, SalesInvoice>(StringComparer.OrdinalIgnoreCase);
    foreach (var row in existingList)
        existingByKey[$"{row.InvoiceNumber}|{row.FinancialYear}"] = row;

    var insertedByKey = new Dictionary<string, SalesInvoice>(StringComparer.OrdinalIgnoreCase);
    var updatedKeys = new HashSet<string>(StringComparer.OrdinalIgnoreCase);
    var errors = new List<object>();

    for (var i = 0; i < entries.Count; i++)
    {
        var rowNumber = i + 2;
        var entry = entries[i];

        entry.Id = 0;
        entry.BusinessId = businessId;
        entry.CustomerName = (entry.CustomerName ?? string.Empty).Trim();
        entry.CustomerGstin = string.IsNullOrWhiteSpace(entry.CustomerGstin)
            ? null
            : entry.CustomerGstin.Trim().ToUpperInvariant();
        entry.InvoiceNumber = (entry.InvoiceNumber ?? string.Empty).Trim();
        entry.PlaceOfSupply = string.IsNullOrWhiteSpace(entry.PlaceOfSupply)
            ? null
            : entry.PlaceOfSupply.Trim();

        if (string.IsNullOrWhiteSpace(entry.CustomerName))
        {
            errors.Add(new { row = rowNumber, message = "Customer Name is required." });
            continue;
        }

        if (entry.CustomerGstin is not null && entry.CustomerGstin.Length != 15)
        {
            errors.Add(new { row = rowNumber, message = "Customer GSTIN must be 15 characters when provided." });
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

        entry.SupplyType = entry.CustomerGstin is not null ? "B2B" : "B2C";

        if (string.IsNullOrWhiteSpace(entry.InvoicePeriod))
            entry.InvoicePeriod = entry.InvoiceDate.ToString("yyyy-MM");

        if (string.IsNullOrWhiteSpace(entry.FinancialYear))
        {
            var startYear = entry.InvoiceDate.Month >= 4
                ? entry.InvoiceDate.Year
                : entry.InvoiceDate.Year - 1;
            entry.FinancialYear = $"{startYear}-{(startYear + 1) % 100:D2}";
        }

        var key = $"{entry.InvoiceNumber}|{entry.FinancialYear}";

        if (existingByKey.TryGetValue(key, out var existing))
        {
            if (lockedSalesInfo.TryGetValue(existing.Id, out var lockReason))
            {
                errors.Add(new { row = rowNumber, message = $"Sales invoice {entry.InvoiceNumber} is locked in {lockReason} and cannot be overwritten." });
                continue;
            }
            existing.CustomerName = entry.CustomerName;
            existing.CustomerGstin = entry.CustomerGstin;
            existing.SupplyType = entry.SupplyType;
            existing.InvoiceDate = entry.InvoiceDate;
            existing.InvoicePeriod = entry.InvoicePeriod;
            existing.PlaceOfSupply = entry.PlaceOfSupply ?? existing.PlaceOfSupply;
            existing.TaxableValue = entry.TaxableValue;
            existing.Igst = entry.Igst;
            existing.Cgst = entry.Cgst;
            existing.Sgst = entry.Sgst;
            updatedKeys.Add(key);
        }
        else if (insertedByKey.TryGetValue(key, out var pending))
        {
            pending.CustomerName = entry.CustomerName;
            pending.CustomerGstin = entry.CustomerGstin;
            pending.SupplyType = entry.SupplyType;
            pending.InvoiceDate = entry.InvoiceDate;
            pending.InvoicePeriod = entry.InvoicePeriod;
            pending.PlaceOfSupply = entry.PlaceOfSupply ?? pending.PlaceOfSupply;
            pending.TaxableValue = entry.TaxableValue;
            pending.Igst = entry.Igst;
            pending.Cgst = entry.Cgst;
            pending.Sgst = entry.Sgst;
        }
        else
        {
            insertedByKey[key] = entry;
            db.SalesInvoices.Add(entry);
        }
    }

    if (insertedByKey.Count > 0 || updatedKeys.Count > 0)
        await db.SaveChangesAsync();

    return Results.Ok(new
    {
        inserted = insertedByKey.Count,
        updated = updatedKeys.Count,
        skipped = errors.Count,
        errors
    });
});

app.MapGet("/api/businesses/{businessId:int}/gstr1/json", async (
    int businessId,
    int? returnId,
    string? period,
    string? financialYear,
    AppDbContext db) =>
{
    var business = await db.Businesses.FirstOrDefaultAsync(b => b.Id == businessId);
    if (business is null)
        return Results.NotFound($"Business {businessId} not found.");

    List<SalesInvoice> invoices;
    string effectivePeriod;

    if (returnId.HasValue)
    {
        var ret = await db.GstReturns
            .Include(r => r.SalesItems)
            .FirstOrDefaultAsync(r => r.BusinessId == businessId && r.Id == returnId.Value);

        if (ret is null)
            return Results.NotFound("GST Return not found.");

        effectivePeriod = ret.ReturnPeriod;
        var salesIds = ret.SalesItems.Select(s => s.SalesInvoiceId).ToList();
        invoices = await db.SalesInvoices
            .Where(s => s.BusinessId == businessId && salesIds.Contains(s.Id))
            .OrderBy(s => s.InvoiceDate)
            .ThenBy(s => s.InvoiceNumber)
            .ToListAsync();
    }
    else
    {
        var query = db.SalesInvoices.Where(s => s.BusinessId == businessId);
        if (!string.IsNullOrWhiteSpace(period))
            query = query.Where(s => s.InvoicePeriod == period.Trim());
        if (!string.IsNullOrWhiteSpace(financialYear))
            query = query.Where(s => s.FinancialYear == financialYear.Trim());

        invoices = await query
            .OrderBy(s => s.InvoiceDate)
            .ThenBy(s => s.InvoiceNumber)
            .ToListAsync();

        effectivePeriod = !string.IsNullOrWhiteSpace(period)
            ? period.Trim()
            : invoices.Select(i => i.InvoicePeriod).OrderByDescending(p => p).FirstOrDefault()
              ?? DateTime.UtcNow.ToString("yyyy-MM");
    }

    if (invoices.Count == 0)
        return Results.BadRequest("No sales invoices found to export for GSTR-1.");

    var fpParts = effectivePeriod.Split('-');
    var fp = fpParts.Length == 2 ? $"{fpParts[1]}{fpParts[0]}" : DateTime.UtcNow.ToString("MMyyyy");
    var supplierStateCode = business.GSTIN.Length >= 2 ? business.GSTIN[..2] : "29";

    static decimal Round2(decimal value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);

    static decimal InferGstRate(decimal taxable, decimal igst, decimal cgst, decimal sgst)
    {
        if (taxable <= 0m) return 0m;
        var raw = (igst + cgst + sgst) / taxable * 100m;
        decimal[] slabs = [0m, 0.1m, 0.25m, 1m, 1.5m, 3m, 5m, 6m, 7.5m, 12m, 18m, 28m];
        foreach (var slab in slabs)
        {
            if (Math.Abs(raw - slab) <= 0.25m)
                return slab;
        }
        return Round2(raw);
    }

    var stateNameToCode = new Dictionary<string, string>(StringComparer.OrdinalIgnoreCase)
    {
        ["Jammu and Kashmir"] = "01", ["Himachal Pradesh"] = "02", ["Punjab"] = "03",
        ["Chandigarh"] = "04", ["Uttarakhand"] = "05", ["Haryana"] = "06", ["Delhi"] = "07",
        ["Rajasthan"] = "08", ["Uttar Pradesh"] = "09", ["Bihar"] = "10", ["Sikkim"] = "11",
        ["Arunachal Pradesh"] = "12", ["Nagaland"] = "13", ["Manipur"] = "14", ["Mizoram"] = "15",
        ["Tripura"] = "16", ["Meghalaya"] = "17", ["Assam"] = "18", ["West Bengal"] = "19",
        ["Jharkhand"] = "20", ["Odisha"] = "21", ["Chhattisgarh"] = "22", ["Madhya Pradesh"] = "23",
        ["Gujarat"] = "24", ["Dadra and Nagar Haveli and Daman and Diu"] = "26",
        ["Maharashtra"] = "27", ["Karnataka"] = "29", ["Goa"] = "30", ["Lakshadweep"] = "31",
        ["Kerala"] = "32", ["Tamil Nadu"] = "33", ["Puducherry"] = "34",
        ["Andaman and Nicobar Islands"] = "35", ["Telangana"] = "36",
        ["Andhra Pradesh"] = "37", ["Ladakh"] = "38"
    };

    string ResolvePos(string? placeOfSupply, string? customerGstin)
    {
        if (!string.IsNullOrWhiteSpace(placeOfSupply))
        {
            var trimmed = placeOfSupply.Trim();
            if (trimmed.Length >= 2 && char.IsDigit(trimmed[0]) && char.IsDigit(trimmed[1]))
                return trimmed[..2];
            if (stateNameToCode.TryGetValue(trimmed, out var code))
                return code;
        }
        if (!string.IsNullOrWhiteSpace(customerGstin) && customerGstin.Length >= 2)
            return customerGstin[..2];
        return supplierStateCode;
    }

    var b2bList = new List<object>();
    var b2clBuckets = new Dictionary<string, List<object>>(StringComparer.OrdinalIgnoreCase);
    var b2csBuckets = new Dictionary<string, (string SplyTy, string Pos, decimal Rate, decimal Txval, decimal Iamt, decimal Camt, decimal Samt)>(StringComparer.OrdinalIgnoreCase);

    var b2bGroups = invoices
        .Where(s => !string.IsNullOrWhiteSpace(s.CustomerGstin))
        .GroupBy(s => s.CustomerGstin!.Trim().ToUpperInvariant())
        .OrderBy(g => g.Key);

    foreach (var group in b2bGroups)
    {
        var invList = new List<object>();
        foreach (var inv in group)
        {
            var pos = ResolvePos(inv.PlaceOfSupply, inv.CustomerGstin);
            var rate = InferGstRate(inv.TaxableValue, inv.Igst, inv.Cgst, inv.Sgst);
            var isInter = inv.Igst > 0m || (inv.Cgst == 0m && inv.Sgst == 0m && pos != supplierStateCode);

            var itmDet = new Dictionary<string, object>
            {
                ["txval"] = Round2(inv.TaxableValue),
                ["rt"] = rate,
            };
            if (isInter)
            {
                itmDet["iamt"] = Round2(inv.Igst);
            }
            else
            {
                itmDet["camt"] = Round2(inv.Cgst);
                itmDet["samt"] = Round2(inv.Sgst);
            }
            itmDet["csamt"] = 0m;

            var totalVal = Round2(inv.TaxableValue + inv.Igst + inv.Cgst + inv.Sgst);
            invList.Add(new Dictionary<string, object>
            {
                ["inum"] = inv.InvoiceNumber,
                ["idt"] = inv.InvoiceDate.ToString("dd-MM-yyyy"),
                ["val"] = totalVal,
                ["pos"] = pos,
                ["rchrg"] = "N",
                ["inv_typ"] = "R",
                ["itms"] = new[]
                {
                    new Dictionary<string, object>
                    {
                        ["num"] = 1,
                        ["itm_det"] = itmDet
                    }
                }
            });
        }

        b2bList.Add(new Dictionary<string, object>
        {
            ["ctin"] = group.Key,
            ["inv"] = invList
        });
    }

    foreach (var inv in invoices.Where(s => string.IsNullOrWhiteSpace(s.CustomerGstin)))
    {
        var pos = ResolvePos(inv.PlaceOfSupply, null);
        var rate = InferGstRate(inv.TaxableValue, inv.Igst, inv.Cgst, inv.Sgst);
        var isInter = inv.Igst > 0m || (inv.Cgst == 0m && inv.Sgst == 0m && pos != supplierStateCode);
        var totalVal = Round2(inv.TaxableValue + inv.Igst + inv.Cgst + inv.Sgst);

        if (isInter && totalVal > 250000m)
        {
            if (!b2clBuckets.TryGetValue(pos, out var list))
            {
                list = new List<object>();
                b2clBuckets[pos] = list;
            }
            list.Add(new Dictionary<string, object>
            {
                ["inum"] = inv.InvoiceNumber,
                ["idt"] = inv.InvoiceDate.ToString("dd-MM-yyyy"),
                ["val"] = totalVal,
                ["itms"] = new[]
                {
                    new Dictionary<string, object>
                    {
                        ["num"] = 1,
                        ["itm_det"] = new Dictionary<string, object>
                        {
                            ["txval"] = Round2(inv.TaxableValue),
                            ["rt"] = rate,
                            ["iamt"] = Round2(inv.Igst),
                            ["csamt"] = 0m
                        }
                    }
                }
            });
        }
        else
        {
            var splyTy = isInter ? "INTER" : "INTRA";
            var key = $"{splyTy}|{pos}|{rate:0.##}";
            if (b2csBuckets.TryGetValue(key, out var cur))
            {
                b2csBuckets[key] = (
                    cur.SplyTy,
                    cur.Pos,
                    cur.Rate,
                    cur.Txval + inv.TaxableValue,
                    cur.Iamt + inv.Igst,
                    cur.Camt + inv.Cgst,
                    cur.Samt + inv.Sgst
                );
            }
            else
            {
                b2csBuckets[key] = (splyTy, pos, rate, inv.TaxableValue, inv.Igst, inv.Cgst, inv.Sgst);
            }
        }
    }

    var b2clList = b2clBuckets
        .OrderBy(kv => kv.Key)
        .Select(kv => new Dictionary<string, object>
        {
            ["pos"] = kv.Key,
            ["inv"] = kv.Value
        })
        .ToList();

    var b2csList = b2csBuckets.Values
        .OrderBy(v => v.Pos)
        .ThenBy(v => v.SplyTy)
        .ThenBy(v => v.Rate)
        .Select(v =>
        {
            var row = new Dictionary<string, object>
            {
                ["sply_ty"] = v.SplyTy,
                ["pos"] = v.Pos,
                ["typ"] = "OE",
                ["rt"] = v.Rate,
                ["txval"] = Round2(v.Txval)
            };
            if (v.SplyTy == "INTER")
            {
                row["iamt"] = Round2(v.Iamt);
            }
            else
            {
                row["camt"] = Round2(v.Camt);
                row["samt"] = Round2(v.Samt);
            }
            row["csamt"] = 0m;
            return row;
        })
        .ToList();

    var payload = new Dictionary<string, object>
    {
        ["gstin"] = business.GSTIN,
        ["fp"] = fp,
        ["version"] = "GST3.2.2",
        ["hash"] = "hash"
    };

    if (b2bList.Count > 0) payload["b2b"] = b2bList;
    if (b2clList.Count > 0) payload["b2cl"] = b2clList;
    if (b2csList.Count > 0) payload["b2cs"] = b2csList;

    return Results.Ok(payload);
});

app.MapFallbackToFile("index.html");

app.Run();

record GenerateGstReturnRequest(
    string ReturnPeriod,
    string? FinancialYear,
    decimal? Tolerance,
    decimal? OutwardTaxableValue,
    decimal? OutwardIgst,
    decimal? OutwardCgst,
    decimal? OutwardSgst
);

record UpdateGstReturnRequest(
    string? Action,
    decimal? OutwardTaxableValue,
    decimal? OutwardIgst,
    decimal? OutwardCgst,
    decimal? OutwardSgst
);
