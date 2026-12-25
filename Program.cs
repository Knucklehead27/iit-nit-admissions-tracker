using AdmissionsTracker.Services;
var builder=WebApplication.CreateBuilder(args.Where(a=>a!="--scan"&&a!="--self-test").ToArray());
var port=Environment.GetEnvironmentVariable("PORT");
if(!string.IsNullOrWhiteSpace(port))builder.WebHost.UseUrls($"http://0.0.0.0:{port}");
builder.Services.AddControllersWithViews();
builder.Services.AddSingleton<IAdmissionRepository,DataStore>();
builder.Services.AddSingleton<AdmissionsService>();
builder.Services.AddSingleton<NoticeExtractor>();
builder.Services.AddSingleton<IAdmissionScanner,AdmissionScanner>();
if(!args.Contains("--scan")&&!args.Contains("--self-test"))builder.Services.AddHostedService<ScanWorker>();
var app=builder.Build();
if(args.Contains("--self-test")) { SelfTest.Run(); return; }
if(args.Contains("--scan")) { await app.Services.GetRequiredService<IAdmissionScanner>().ScanAsync(CancellationToken.None); return; }
app.Use(async (ctx,next)=>{
    ctx.Response.Headers["X-Content-Type-Options"]="nosniff";
    ctx.Response.Headers["Referrer-Policy"]="strict-origin-when-cross-origin";
    ctx.Response.Headers["Content-Security-Policy"]="default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com; img-src 'self' data:; connect-src 'self'; frame-ancestors 'none'; base-uri 'none'; object-src 'none'";
    if (ctx.Request.Path.StartsWithSegments("/assets"))
        ctx.Response.Headers["Cache-Control"]="no-store, max-age=0";
    await next();
});
app.UseStaticFiles();
app.MapControllers();
app.Run();
