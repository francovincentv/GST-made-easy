using System;
using Microsoft.EntityFrameworkCore.Migrations;
using Npgsql.EntityFrameworkCore.PostgreSQL.Metadata;

#nullable disable

namespace GstConnect.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddGstReturns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.CreateTable(
                name: "GstReturns",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    BusinessId = table.Column<int>(type: "integer", nullable: false),
                    ReturnType = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    ReturnPeriod = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    FinancialYear = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    Status = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false),
                    MatchedInvoiceCount = table.Column<int>(type: "integer", nullable: false),
                    EligibleTaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    EligibleIgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    EligibleCgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    EligibleSgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    OutwardTaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    OutwardIgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    OutwardCgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    OutwardSgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    NetIgstPayable = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    NetCgstPayable = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    NetSgstPayable = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    CreatedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: false),
                    LockedAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true),
                    FiledAt = table.Column<DateTime>(type: "timestamp with time zone", nullable: true)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GstReturns", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GstReturns_Businesses_BusinessId",
                        column: x => x.BusinessId,
                        principalTable: "Businesses",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });

            migrationBuilder.CreateTable(
                name: "GstReturnItems",
                columns: table => new
                {
                    Id = table.Column<int>(type: "integer", nullable: false)
                        .Annotation("Npgsql:ValueGenerationStrategy", NpgsqlValueGenerationStrategy.IdentityByDefaultColumn),
                    GstReturnId = table.Column<int>(type: "integer", nullable: false),
                    BusinessId = table.Column<int>(type: "integer", nullable: false),
                    PurchaseRegisterId = table.Column<int>(type: "integer", nullable: false),
                    Gstr2bEntryId = table.Column<int>(type: "integer", nullable: false),
                    SupplierName = table.Column<string>(type: "character varying(200)", maxLength: 200, nullable: true),
                    SupplierGstin = table.Column<string>(type: "character varying(15)", maxLength: 15, nullable: false),
                    InvoiceNumber = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    InvoiceDate = table.Column<DateOnly>(type: "date", nullable: false),
                    FinancialYear = table.Column<string>(type: "character varying(7)", maxLength: 7, nullable: false),
                    ClaimedTaxableValue = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    ClaimedIgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    ClaimedCgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    ClaimedSgst = table.Column<decimal>(type: "numeric(18,2)", nullable: false),
                    MatchStatus = table.Column<string>(type: "character varying(30)", maxLength: 30, nullable: false),
                    ClaimAction = table.Column<string>(type: "character varying(20)", maxLength: 20, nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_GstReturnItems", x => x.Id);
                    table.ForeignKey(
                        name: "FK_GstReturnItems_GstReturns_GstReturnId",
                        column: x => x.GstReturnId,
                        principalTable: "GstReturns",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                    table.ForeignKey(
                        name: "FK_GstReturnItems_Gstr2bEntries_Gstr2bEntryId",
                        column: x => x.Gstr2bEntryId,
                        principalTable: "Gstr2bEntries",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                    table.ForeignKey(
                        name: "FK_GstReturnItems_PurchaseRegisters_PurchaseRegisterId",
                        column: x => x.PurchaseRegisterId,
                        principalTable: "PurchaseRegisters",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Restrict);
                });

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnItems_BusinessId_Gstr2bEntryId",
                table: "GstReturnItems",
                columns: new[] { "BusinessId", "Gstr2bEntryId" });

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnItems_BusinessId_PurchaseRegisterId",
                table: "GstReturnItems",
                columns: new[] { "BusinessId", "PurchaseRegisterId" },
                unique: true);

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnItems_GstReturnId",
                table: "GstReturnItems",
                column: "GstReturnId");

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnItems_Gstr2bEntryId",
                table: "GstReturnItems",
                column: "Gstr2bEntryId");

            migrationBuilder.CreateIndex(
                name: "IX_GstReturnItems_PurchaseRegisterId",
                table: "GstReturnItems",
                column: "PurchaseRegisterId");

            migrationBuilder.CreateIndex(
                name: "IX_GstReturns_BusinessId_ReturnType_ReturnPeriod",
                table: "GstReturns",
                columns: new[] { "BusinessId", "ReturnType", "ReturnPeriod" },
                unique: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "GstReturnItems");

            migrationBuilder.DropTable(
                name: "GstReturns");
        }
    }
}
