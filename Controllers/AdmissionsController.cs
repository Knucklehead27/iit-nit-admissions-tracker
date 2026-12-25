using AdmissionsTracker.Services;
using Microsoft.AspNetCore.Mvc;

namespace AdmissionsTracker.Controllers;
[ApiController]
[Route("api")]
public sealed class AdmissionsController(AdmissionsService store,IAdmissionScanner scanner) : ControllerBase
{
    [HttpGet("health")] public IActionResult Health() => Ok(new {ok=true,architecture="N-tier",extractionVersion=3,storage=store.Provider,ocrAvailable=scanner.OcrAvailable,service="IIT/NIT Admissions Tracker",backend="ASP.NET Core MVC",frontend="React",refreshIntervalHours=6,refreshRunning=scanner.Running,pdfReaderAvailable=scanner.PdfAvailable,lastChecked=store.LastChecked,candidateCount=store.Candidates().Length});
    [HttpGet("admissions")] public IActionResult Admissions() => Ok(store.Applications());
    [HttpGet("institutes")] public IActionResult Institutes() => Ok(store.Institutes());
    [HttpGet("candidates")] public IActionResult Candidates() => Ok(store.Applications());
    [HttpGet("discoveries")] public IActionResult Discoveries() => Ok(store.Candidates().Select(c=>new {c.Title,url=c.NoticeUrl,isPdf=c.Kind=="PDF",c.Institution,c.SourceName,c.SourceUrl,lastChecked=c.CheckedAt}));
    [HttpGet("sources")] public IActionResult Sources() => Ok(store.SourceRows());
    [HttpPost("refresh")] public IActionResult Refresh()
    {
        var result=scanner.Request();
        return StatusCode(result.Code,new {message=result.Message});
    }
}
