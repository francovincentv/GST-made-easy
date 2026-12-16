using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace GstConnect.Api.Migrations
{
    /// <inheritdoc />
    public partial class AddSupplierNameToPurchaseRegisters : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<string>(
                name: "SupplierName",
                table: "PurchaseRegisters",
                type: "character varying(200)",
                maxLength: 200,
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "SupplierName",
                table: "PurchaseRegisters");
        }
    }
}
