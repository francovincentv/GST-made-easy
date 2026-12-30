using System.Security.Claims;
using GstConnect.Api.Data;
using GstConnect.Api.Models;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;

namespace GstConnect.Api.Auth;

public record OwnerAccountRequest(string? FullName, string? Email, string? Password);

public record RegisterBusinessRequest(
    string? BusinessName,
    string? Gstin,
    string? Pan,
    string? Email,
    string? Phone,
    OwnerAccountRequest? Owner);

public record LoginRequest(string? Email, string? Password);

public static class AccountEndpoints
{
    public static void MapAccountEndpoints(this WebApplication app)
    {
        app.MapGet("/api/auth/me", async (ClaimsPrincipal principal, UserManager<ZiraUser> users) =>
        {
            var user = await users.GetUserAsync(principal);
            return Results.Ok(new { user = user is { IsActive: true } ? Describe(user) : null });
        });

        app.MapPost("/api/auth/login", async (
            LoginRequest req,
            UserManager<ZiraUser> users,
            SignInManager<ZiraUser> signIn) =>
        {
            const string invalid = "Incorrect email or password.";
            var user = await users.FindByEmailAsync((req.Email ?? string.Empty).Trim());
            if (user is not { IsActive: true })
                return Results.Json(invalid, statusCode: StatusCodes.Status401Unauthorized);

            var result = await signIn.PasswordSignInAsync(user, req.Password ?? string.Empty, isPersistent: false, lockoutOnFailure: true);
            if (result.IsLockedOut)
                return Results.Json("Too many failed attempts. Try again in a few minutes.", statusCode: StatusCodes.Status429TooManyRequests);
            if (!result.Succeeded)
                return Results.Json(invalid, statusCode: StatusCodes.Status401Unauthorized);

            user.LastLoginAt = DateTime.UtcNow;
            await users.UpdateAsync(user);
            return Results.Ok(new { user = Describe(user) });
        });

        app.MapPost("/api/auth/logout", async (SignInManager<ZiraUser> signIn) =>
        {
            await signIn.SignOutAsync();
            return Results.NoContent();
        });

        // Registering a company also creates its owner account, unless already signed in.
        app.MapPost("/api/businesses", async (
            RegisterBusinessRequest req,
            ClaimsPrincipal principal,
            AppDbContext db,
            UserManager<ZiraUser> users,
            SignInManager<ZiraUser> signIn) =>
        {
            var name = (req.BusinessName ?? string.Empty).Trim();
            var gstin = (req.Gstin ?? string.Empty).Trim().ToUpperInvariant();
            var pan = (req.Pan ?? string.Empty).Trim().ToUpperInvariant();

            if (name.Length == 0) return Results.BadRequest("Business name is required.");
            if (name.Length > 200) return Results.BadRequest("Business name is too long.");
            if (gstin.Length != 15) return Results.BadRequest("GSTIN must contain exactly 15 characters.");
            if (pan.Length != 10) return Results.BadRequest("PAN must contain exactly 10 characters.");
            if (await db.Businesses.AnyAsync(b => b.GSTIN == gstin))
                return Results.Conflict("This GSTIN is already registered.");

            var user = await users.GetUserAsync(principal);
            var isNewUser = user is null;
            await using var transaction = await db.Database.BeginTransactionAsync();

            if (user is null)
            {
                var fullName = (req.Owner?.FullName ?? string.Empty).Trim();
                var email = (req.Owner?.Email ?? string.Empty).Trim();
                var password = req.Owner?.Password ?? string.Empty;

                if (fullName.Length is 0 or > 150) return Results.BadRequest("Your name is required (up to 150 characters).");
                if (!new System.ComponentModel.DataAnnotations.EmailAddressAttribute().IsValid(email) || email.Length > 256)
                    return Results.BadRequest("A valid login email is required.");
                if (await users.FindByEmailAsync(email) is not null)
                    return Results.Conflict("An account with this email already exists. Sign in first, then register the company.");

                user = new ZiraUser { FullName = fullName, Email = email, UserName = email };
                var created = await users.CreateAsync(user, password);
                if (!created.Succeeded)
                    return Results.BadRequest(string.Join(" ", created.Errors.Select(e => e.Description)));
            }
            else if (!user.IsActive)
            {
                return Results.Json("This account is disabled.", statusCode: StatusCodes.Status403Forbidden);
            }

            var business = new Business
            {
                BusinessName = name,
                GSTIN = gstin,
                PAN = pan,
                Email = string.IsNullOrWhiteSpace(req.Email) ? null : req.Email.Trim(),
                Phone = string.IsNullOrWhiteSpace(req.Phone) ? null : req.Phone.Trim(),
            };
            db.BusinessUsers.Add(new BusinessUser
            {
                Business = business,
                UserId = user.Id,
                Role = BusinessRoles.Owner,
                AddedByUserId = user.Id,
            });
            await db.SaveChangesAsync();
            await transaction.CommitAsync();

            if (isNewUser) await signIn.SignInAsync(user, isPersistent: false);

            return Results.Created(
                $"/api/businesses/{business.Id}",
                Describe(business, hasOwner: true, BusinessRoles.Owner));
        });

        // The signed-in user's companies, plus older companies that have no owner yet.
        app.MapGet("/api/businesses", async (ClaimsPrincipal principal, AppDbContext db) =>
        {
            var userId = principal.FindFirstValue(ClaimTypes.NameIdentifier);
            var rows = await db.Businesses
                .Select(b => new
                {
                    Business = b,
                    HasOwner = db.BusinessUsers.Any(m => m.BusinessId == b.Id),
                    Role = db.BusinessUsers
                        .Where(m => m.BusinessId == b.Id && m.UserId == userId && m.User!.IsActive)
                        .Select(m => m.Role)
                        .FirstOrDefault(),
                })
                .Where(x => !x.HasOwner || x.Role != null)
                .OrderBy(x => x.Business.BusinessName)
                .ToListAsync();

            return Results.Ok(rows.Select(x => Describe(x.Business, x.HasOwner, x.Role)));
        });

        // Membership is checked by UseBusinessAccess.
        app.MapGet("/api/businesses/{businessId:int}/users", async (int businessId, AppDbContext db) =>
            Results.Ok(await db.BusinessUsers
                .Where(m => m.BusinessId == businessId)
                .OrderBy(m => m.AddedAt)
                .Select(m => new { id = m.UserId, name = m.User!.FullName, email = m.User.Email, role = m.Role, isActive = m.User.IsActive })
                .ToListAsync()));
    }

    private static object Describe(ZiraUser user) => new { user.Id, user.FullName, user.Email };

    private static object Describe(Business b, bool hasOwner, string? role) =>
        new { b.Id, b.BusinessName, gstin = b.GSTIN, pan = b.PAN, b.Email, b.Phone, b.CreatedAt, hasOwner, role };
}
