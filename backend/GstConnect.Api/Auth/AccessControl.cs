using System.Security.Claims;
using GstConnect.Api.Data;
using GstConnect.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace GstConnect.Api.Auth;

public static class AccessControl
{
    public const string RoleItemKey = "BusinessRole";

    /// <summary>Blocks state-changing API calls that a browser sends from another site.</summary>
    public static IApplicationBuilder UseCrossSiteGuard(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            var method = context.Request.Method;
            var site = context.Request.Headers["Sec-Fetch-Site"].ToString();
            if (context.Request.Path.StartsWithSegments("/api")
                && !HttpMethods.IsGet(method) && !HttpMethods.IsHead(method) && !HttpMethods.IsOptions(method)
                && (site == "cross-site" || site == "same-site"))
            {
                context.Response.StatusCode = StatusCodes.Status403Forbidden;
                return;
            }

            await next();
        });

    /// <summary>
    /// Enforces membership on every route that has a {businessId}. Companies with no
    /// members were registered before sign-in existed and stay open.
    /// </summary>
    public static IApplicationBuilder UseBusinessAccess(this IApplicationBuilder app) =>
        app.Use(async (context, next) =>
        {
            if (context.Request.RouteValues.TryGetValue("businessId", out var raw)
                && int.TryParse(raw?.ToString(), out var businessId))
            {
                var db = context.RequestServices.GetRequiredService<AppDbContext>();

                if (await db.BusinessUsers.AnyAsync(m => m.BusinessId == businessId))
                {
                    var userId = context.User.FindFirstValue(ClaimTypes.NameIdentifier);
                    if (userId is null)
                    {
                        await Deny(context, StatusCodes.Status401Unauthorized, "Please sign in to continue.");
                        return;
                    }

                    var role = await db.BusinessUsers
                        .Where(m => m.BusinessId == businessId && m.UserId == userId && m.User!.IsActive)
                        .Select(m => m.Role)
                        .FirstOrDefaultAsync();

                    if (role is null)
                    {
                        await Deny(context, StatusCodes.Status403Forbidden, "You do not have access to this company.");
                        return;
                    }

                    var readOnly = HttpMethods.IsGet(context.Request.Method) || HttpMethods.IsHead(context.Request.Method);
                    if (!readOnly && role != BusinessRoles.Owner && role != BusinessRoles.Accountant)
                    {
                        await Deny(context, StatusCodes.Status403Forbidden, "Your role allows viewing only.");
                        return;
                    }

                    context.Items[RoleItemKey] = role;
                }
            }

            await next();
        });

    private static Task Deny(HttpContext context, int status, string message)
    {
        context.Response.StatusCode = status;
        return context.Response.WriteAsJsonAsync(message);
    }
}
