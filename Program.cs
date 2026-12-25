using AdmissionsTracker.Services;

var runtimeArguments = args.Where(argument => argument is not "--scan" and not "--self-test").ToArray();
var builder = WebApplication.CreateBuilder(runtimeArguments);

var port = Environment.GetEnvironmentVariable("PORT");
if (!string.IsNullOrWhiteSpace(port))
{
    builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
}

builder.Services.AddControllersWithViews();

var persistenceProvider = builder.Configuration["Persistence:Provider"];
var databaseUrl = builder.Configuration.GetConnectionString("AdmissionsDb")
    ?? Environment.GetEnvironmentVariable("DATABASE_URL");
var usePostgres = string.Equals(persistenceProvider, "postgres", StringComparison.OrdinalIgnoreCase)
    || !string.IsNullOrWhiteSpace(databaseUrl);

builder.Services.AddSingleton<IAdmissionRepository>(services => usePostgres
    ? new PostgresAdmissionRepository(
        services.GetRequiredService<IHostEnvironment>(),
        services.GetRequiredService<IConfiguration>())
    : new JsonAdmissionRepository(services.GetRequiredService<IHostEnvironment>()));
builder.Services.AddSingleton<AdmissionsService>();
builder.Services.AddSingleton<NoticeExtractor>();
builder.Services.AddSingleton<IAdmissionScanner, AdmissionScanner>();

if (!args.Contains("--scan") && !args.Contains("--self-test"))
{
    builder.Services.AddHostedService<ScanWorker>();
}

var app=builder.Build();

if (args.Contains("--self-test"))
{
    SelfTest.Run();
    return;
}

if (args.Contains("--scan"))
{
    await app.Services.GetRequiredService<IAdmissionScanner>().ScanAsync(CancellationToken.None);
    return;
}

app.Use(async (context, next) =>
{
    context.Response.Headers["X-Content-Type-Options"] = "nosniff";
    context.Response.Headers["Referrer-Policy"] = "strict-origin-when-cross-origin";
    context.Response.Headers["Content-Security-Policy"] =
        "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; " +
        "font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; " +
        "frame-ancestors 'none'; base-uri 'none'; object-src 'none'";

    if (context.Request.Path.StartsWithSegments("/assets"))
    {
        context.Response.Headers["Cache-Control"] = "no-store, max-age=0";
    }

    await next();
});

app.UseStaticFiles();
app.MapControllers();
app.Run();
