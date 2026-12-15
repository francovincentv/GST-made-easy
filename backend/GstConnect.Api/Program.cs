using GstConnect.Api.Data;
using Microsoft.EntityFrameworkCore;
using GstConnect.Api.Models;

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

    if (business.GSTIN.Length != 15)
        return Results.BadRequest("GSTIN must contain exactly 15 characters.");

    if (business.PAN.Length != 10)
        return Results.BadRequest("PAN must contain exactly 10 characters.");

    business.GSTIN = business.GSTIN.Trim().ToUpperInvariant();
    business.PAN = business.PAN.Trim().ToUpperInvariant();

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
app.Run();