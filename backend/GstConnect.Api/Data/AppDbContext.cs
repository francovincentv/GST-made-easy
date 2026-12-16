using GstConnect.Api.Models;
using Microsoft.EntityFrameworkCore;

namespace GstConnect.Api.Data;

public class AppDbContext : DbContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    public DbSet<Business> Businesses => Set<Business>();
    public DbSet<PurchaseRegister> PurchaseRegisters => Set<PurchaseRegister>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<Business>()
            .HasIndex(b => b.GSTIN)
            .IsUnique();

        modelBuilder.Entity<PurchaseRegister>(entity =>
        {
            entity.HasOne(p => p.Business)
                .WithMany()
                .HasForeignKey(p => p.BusinessId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(p => new { p.BusinessId, p.SupplierGstin, p.InvoiceNumber, p.FinancialYear })
                .IsUnique();

            entity.HasIndex(p => new { p.BusinessId, p.PurchaseRegisterPeriod });
            entity.HasIndex(p => new { p.BusinessId, p.Gstr2bPeriod });
        });
    }
}
