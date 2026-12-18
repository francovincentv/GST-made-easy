using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GstConnect.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddGstReturnSalesItems : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GstReturnSalesItems",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    GstReturnId = table.Column<int>(type: "integer", nullable: false),
                    BusinessId = table.Column<int>(type: "integer", nullable: false),
                    SalesInvoiceId = table.Column<int>(type: "integer", nullable: false),
                    CustomerName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: false),
                    CustomerGstin = table.Column<string>(type: "character varying(15)", maxLength: 15, nullable: true),
                    SupplyType = table.Column<string>(type: "character varying(10)", maxLength: 10, nullable: false),
                    InvoiceNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    InvoiceDate = table.Column<DateOnly>(type: "date", nullable: false),
                    FinancialYear = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    InvoicePeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    TaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Igst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Cgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    Sgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GstReturnSalesItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GstReturnSalesItems_GstReturns_GstReturnId",
                        column: x => x.GstReturnId,
                        principalTable: "GstReturns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GstReturnSalesItems_SalesInvoices_SalesInvoiceId",
                        column: x => x.SalesInvoiceId,
                        principalTable: "SalesInvoices",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnSalesItems_BusinessId_SalesInvoiceId",
                table: "GstReturnSalesItems",
                columns: new[] { "BusinessId", "SalesInvoiceId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnSalesItems_GstReturnId",
                table: "GstReturnSalesItems",
                column: "GstReturnId");

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnSalesItems_SalesInvoiceId",
                table: "GstReturnSalesItems",
                column: "SalesInvoiceId");
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "GstReturnSalesItems");
        }
    }
}
