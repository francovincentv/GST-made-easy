using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GstConnect.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddSalesInvoices : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "SalesInvoices",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    BusinessId = table.Column<int>(type: "integer", nullable: false),
                    CustomerName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    CustomerGstin = table.Column<string>(type: "character varying(15)", maxLength: 15, nullable: true),
                    SupplyType = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    InvoiceNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    InvoiceDate = table.Column<DateOnly>(type: "date", nullable: false),
                    FinancialYear = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    InvoicePeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    PlaceOfSupply = table.Column<string>(type: "character varying(100)", maxLength: 100, nullable: true),
                    TaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Igst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Cgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Sgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_SalesInvoices", x => x.Id);
                    table.ForeignKey(
                        name: "FK_SalesInvoices_Businesses_BusinessId",
                        column: x => x.BusinessId,
                        principalTable: "Businesses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_BusinessId_InvoiceNumber_FinancialYear",
                table: "SalesInvoices",
                columns: new[] { "BusinessId", "InvoiceNumber", "FinancialYear" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_SalesInvoices_BusinessId_InvoicePeriod",
                table: "SalesInvoices",
                columns: new[] { "BusinessId", "InvoicePeriod" });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "SalesInvoices");
        }
    }
}
