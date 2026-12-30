using GstConnect.Api.Models;
using Microsoft.AspNetCore.DataProtection.EntityFrameworkCore;
using Microsoft.AspNetCore.Identity;
using Microsoft.AspNetCore.Identity.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore;

namespace GstConnect.Api.Data;

public class AppDbContext : IdentityUserContext<ZiraUser>, IDataProtectionKeyContext
{
    public AppDbContext(DbContextOptions<AppDbContext> options)
        : base(options)
    {
    }

    public DbSet<BusinessUser> BusinessUsers => Set<BusinessUser>();
    public DbSet<DataProtectionKey> DataProtectionKeys => Set<DataProtectionKey>();
    public DbSet<Business> Businesses => Set<Business>();
    public DbSet<PurchaseRegister> PurchaseRegisters => Set<PurchaseRegister>();
    public DbSet<Gstr2bEntry> Gstr2bEntries => Set<Gstr2bEntry>();
    public DbSet<GstReturn> GstReturns => Set<GstReturn>();
    public DbSet<GstReturnItem> GstReturnItems => Set<GstReturnItem>();
    public DbSet<SalesInvoice> SalesInvoices => Set<SalesInvoice>();
    public DbSet<GstReturnSalesItem> GstReturnSalesItems => Set<GstReturnSalesItem>();

    protected override void OnModelCreating(ModelBuilder modelBuilder)
    {
        base.OnModelCreating(modelBuilder);

        modelBuilder.Entity<ZiraUser>(entity =>
        {
            entity.ToTable("Users");
            entity.Property(u => u.Id).HasMaxLength(15);
        });
        modelBuilder.Entity<IdentityUserClaim<string>>().ToTable("UserClaims");
        modelBuilder.Entity<IdentityUserLogin<string>>().ToTable("UserLogins");
        modelBuilder.Entity<IdentityUserToken<string>>().ToTable("UserTokens");

        modelBuilder.Entity<BusinessUser>(entity =>
        {
            entity.ToTable("BusinessUsers", t => t.HasCheckConstraint(
                "CK_BusinessUsers_Role", "\"Role\" IN ('Owner', 'Accountant', 'Viewer')"));
            entity.HasKey(m => new { m.BusinessId, m.UserId });
            entity.HasOne(m => m.Business).WithMany().HasForeignKey(m => m.BusinessId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne(m => m.User).WithMany().HasForeignKey(m => m.UserId).OnDelete(DeleteBehavior.Cascade);
            entity.HasOne<ZiraUser>().WithMany().HasForeignKey(m => m.AddedByUserId).OnDelete(DeleteBehavior.SetNull);
        });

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

        modelBuilder.Entity<Gstr2bEntry>(entity =>
        {
            entity.HasOne(g => g.Business)
                .WithMany()
                .HasForeignKey(g => g.BusinessId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(g => new { g.BusinessId, g.SupplierGstin, g.InvoiceNumber, g.FinancialYear })
                .IsUnique();

            entity.HasIndex(g => new { g.BusinessId, g.Gstr2bPeriod });
        });

        modelBuilder.Entity<GstReturn>(entity =>
        {
            entity.HasOne(r => r.Business)
                .WithMany()
                .HasForeignKey(r => r.BusinessId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(r => new { r.BusinessId, r.ReturnType, r.ReturnPeriod })
                .IsUnique();
        });

        modelBuilder.Entity<GstReturnItem>(entity =>
        {
            entity.HasOne(i => i.GstReturn)
                .WithMany(r => r.Items)
                .HasForeignKey(i => i.GstReturnId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(i => i.PurchaseRegister)
                .WithMany()
                .HasForeignKey(i => i.PurchaseRegisterId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasOne(i => i.Gstr2bEntry)
                .WithMany()
                .HasForeignKey(i => i.Gstr2bEntryId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(i => new { i.BusinessId, i.PurchaseRegisterId })
                .IsUnique();

            entity.HasIndex(i => new { i.BusinessId, i.Gstr2bEntryId });
        });

        modelBuilder.Entity<SalesInvoice>(entity =>
        {
            entity.HasOne(s => s.Business)
                .WithMany()
                .HasForeignKey(s => s.BusinessId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasIndex(s => new { s.BusinessId, s.InvoiceNumber, s.FinancialYear })
                .IsUnique();

            entity.HasIndex(s => new { s.BusinessId, s.InvoicePeriod });
        });

        modelBuilder.Entity<GstReturnSalesItem>(entity =>
        {
            entity.HasOne(i => i.GstReturn)
                .WithMany(r => r.SalesItems)
                .HasForeignKey(i => i.GstReturnId)
                .OnDelete(DeleteBehavior.Cascade);

            entity.HasOne(i => i.SalesInvoice)
                .WithMany()
                .HasForeignKey(i => i.SalesInvoiceId)
                .OnDelete(DeleteBehavior.Restrict);

            entity.HasIndex(i => new { i.BusinessId, i.SalesInvoiceId })
                .IsUnique();
        });
    }
}
