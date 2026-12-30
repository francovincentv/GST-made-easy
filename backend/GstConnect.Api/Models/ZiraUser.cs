using System.ComponentModel.DataAnnotations;
using System.Security.Cryptography;
using Microsoft.AspNetCore.Identity;

namespace GstConnect.Api.Models;

public class ZiraUser : IdentityUser
{
    // No I, L, O or U, which are easy to misread.
    private const string IdAlphabet = "0123456789ABCDEFGHJKMNPQRSTVWXYZ";

    public ZiraUser()
    {
        Id = "USR" + RandomNumberGenerator.GetString(IdAlphabet, 12);
    }

    [Required]
    [MaxLength(150)]
    public string FullName { get; set; } = string.Empty;

    public bool IsActive { get; set; } = true;
    public DateTime CreatedAt { get; set; } = DateTime.UtcNow;
    public DateTime? LastLoginAt { get; set; }
}
