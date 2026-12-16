using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GstConnect.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddPurchaseRegisters : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "PurchaseRegisters",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    BusinessId = table.Column<int>(type: "integer", nullable: false),
                    SupplierGstin = table.Column<string>(type: "character varying(15)", maxLength: 15, nullable: false),
                    InvoiceNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    InvoiceDate = table.Column<DateOnly>(type: "date", nullable: false),
                    FinancialYear = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    InvoicePeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    PurchaseRegisterPeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    Gstr2bPeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: true),
                    TaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Igst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Cgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Sgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PurchaseRegisters", x => x.Id);
                    table.ForeignKey(
                        name: "FK_PurchaseRegisters_Businesses_BusinessId",
                        column: x => x.BusinessId,
                        principalTable: "Businesses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseRegisters_BusinessId_Gstr2bPeriod",
                table: "PurchaseRegisters",
                columns: new[] { "BusinessId", "Gstr2bPeriod" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseRegisters_BusinessId_PurchaseRegisterPeriod",
                table: "PurchaseRegisters",
                columns: new[] { "BusinessId", "PurchaseRegisterPeriod" });

            migrationBuilder.CreateIndex(
                name: "IX_PurchaseRegisters_BusinessId_SupplierGstin_InvoiceNumber_Fi~",
                table: "PurchaseRegisters",
                columns: new[] { "BusinessId", "SupplierGstin", "InvoiceNumber", "FinancialYear" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PurchaseRegisters");
        }
    }
}
