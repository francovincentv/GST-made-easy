using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GstConnect.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddGstr2bEntries : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "Gstr2bEntries",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    BusinessId = table.Column<int>(type: "integer", nullable: false),
                    SupplierName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    SupplierGstin = table.Column<string>(type: "character varying(15)", maxLength: 15, nullable: false),
                    InvoiceNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    InvoiceDate = table.Column<DateOnly>(type: "date", nullable: false),
                    FinancialYear = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    InvoicePeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    Gstr2bPeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    TaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Igst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Cgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Sgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    ItcAvailability = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_Gstr2bEntries", x => x.Id);
                    table.ForeignKey(
                        name: "FK_Gstr2bEntries_Businesses_BusinessId",
                        column: x => x.BusinessId,
                        principalTable: "Businesses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_Gstr2bEntries_BusinessId_Gstr2bPeriod",
                table: "Gstr2bEntries",
                columns: new[] { "BusinessId", "Gstr2bPeriod" });

            migrationBuilder.CreateIndex(
                name: "IX_Gstr2bEntries_BusinessId_SupplierGstin_InvoiceNumber_Finan~",
                table: "Gstr2bEntries",
                columns: new[] { "BusinessId", "SupplierGstin", "InvoiceNumber", "FinancialYear" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "Gstr2bEntries");
        }
    }
}
