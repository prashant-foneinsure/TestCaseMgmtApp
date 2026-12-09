using System.Text;
using System.Text.Json.Serialization;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.IdentityModel.Tokens;
using Microsoft.OpenApi;
using Scalar.AspNetCore;
using TestCaseMgmt.Api.Configuration;
using TestCaseMgmt.Api.Data;
using TestCaseMgmt.Api.Domain.Entities;
using TestCaseMgmt.Api.Filters;
using TestCaseMgmt.Api.Services;

var builder = WebApplication.CreateBuilder(args);

var connectionString = builder.Configuration.GetConnectionString("DefaultConnection");
if (string.IsNullOrWhiteSpace(connectionString))
{
    throw new InvalidOperationException(
        "ConnectionStrings:DefaultConnection is not configured. Set it in appsettings.Development.json or environment variables.");
}

var jwtSection = builder.Configuration.GetSection(JwtOptions.SectionName);
var jwtOptions = jwtSection.Get<JwtOptions>() ?? new JwtOptions();
if (string.IsNullOrWhiteSpace(jwtOptions.SecretKey) || Encoding.UTF8.GetByteCount(jwtOptions.SecretKey) < 32)
{
    throw new InvalidOperationException(
        "Jwt:SecretKey is missing or shorter than 32 bytes. Configure a strong secret in appsettings.Development.json or environment variables.");
}

var storageSection = builder.Configuration.GetSection(StorageOptions.SectionName);
var storageOptions = storageSection.Get<StorageOptions>() ?? new StorageOptions();
if (string.IsNullOrWhiteSpace(storageOptions.UploadsPath))
{
    throw new InvalidOperationException(
        "Storage:UploadsPath is not configured. Set it in appsettings.Development.json or environment variables.");
}

builder.Services.Configure<JwtOptions>(jwtSection);
builder.Services.Configure<StorageOptions>(storageSection);

builder.Services.AddDbContext<AppDbContext>(options =>
    options.UseSqlServer(connectionString));

builder.Services.AddScoped<IPasswordHasher<User>, PasswordHasher<User>>();
builder.Services.AddSingleton<JwtTokenService>();
builder.Services.AddScoped<ProjectAccessService>();
builder.Services.AddScoped<CaseNumberService>();
builder.Services.AddScoped<WorkItemNumberService>();
builder.Services.AddScoped<WorkItemService>();
builder.Services.AddScoped<TraceabilityCoverageService>();
builder.Services.AddScoped<TestCaseBulkImportService>();
builder.Services.AddScoped<TestCaseSpreadsheetService>();
builder.Services.AddSingleton<AttachmentStorageService>();
builder.Services.AddScoped<PasswordChangeRequiredFilter>();

builder.Services
    .AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(options =>
    {
        options.MapInboundClaims = false;
        options.TokenValidationParameters = new TokenValidationParameters
        {
            ValidateIssuer = true,
            ValidIssuer = jwtOptions.Issuer,
            ValidateAudience = true,
            ValidAudience = jwtOptions.Audience,
            ValidateIssuerSigningKey = true,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwtOptions.SecretKey)),
            ValidateLifetime = true,
            ClockSkew = TimeSpan.FromMinutes(1),
            NameClaimType = "name",
            RoleClaimType = System.Security.Claims.ClaimTypes.Role
        };
    });

builder.Services.AddAuthorization();

builder.Services
    .AddControllers(options =>
    {
        options.Filters.AddService<PasswordChangeRequiredFilter>();
    })
    .AddJsonOptions(options =>
    {
        options.JsonSerializerOptions.Converters.Add(new JsonStringEnumConverter());
    });

builder.Services.AddCors(options =>
{
    options.AddPolicy("DevCors", policy =>
        policy.WithOrigins("http://127.0.0.1:5173", "http://localhost:5173")
            .AllowAnyHeader()
            .AllowAnyMethod());
});

builder.Services.AddOpenApi(options =>
{
    options.AddDocumentTransformer((document, _, _) =>
    {
        document.Info = new OpenApiInfo
        {
            Title = "TestCaseMgmt API",
            Version = "v1",
            Description = "Enterprise Test Case Management System API (Slice 1a)"
        };

        document.Components ??= new OpenApiComponents();
        document.Components.SecuritySchemes ??= new Dictionary<string, IOpenApiSecurityScheme>();
        document.Components.SecuritySchemes["Bearer"] = new OpenApiSecurityScheme
        {
            Type = SecuritySchemeType.Http,
            Scheme = "bearer",
            BearerFormat = "JWT",
            In = ParameterLocation.Header,
            Description = "Enter JWT Bearer token"
        };

        return Task.CompletedTask;
    });
});

var app = builder.Build();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.Title = "TestCaseMgmt API Reference";
    });
    app.UseCors("DevCors");
}

app.UseAuthentication();
app.UseAuthorization();
app.MapControllers();

await DbInitializer.SeedAsync(app.Services);

app.Run();
